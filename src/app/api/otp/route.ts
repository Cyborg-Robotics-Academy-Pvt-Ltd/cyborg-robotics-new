import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import { FieldValue, type DocumentData } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase-admin";
import { sendTrialBookingManagementCode, sendTrialRescheduleEmails } from "@/lib/mailer";
import { getTrimmedString, slotIdFor, validateSlotFields } from "@/lib/free-trial-validation";
import { getTrialAvailabilityOverride } from "@/lib/trial-availability-server";
import { syncTrialBookingToGoogleCalendar } from "@/lib/google-calendar";

export const runtime = "nodejs";

const CODE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 15 * 60 * 1000;
const RESEND_WAIT_MS = 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function hashesMatch(left: string, right: string) {
  const leftBuffer = Buffer.from(left, "hex");
  const rightBuffer = Buffer.from(right, "hex");
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function fail(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

function toBooking(id: string, data: DocumentData) {
  return {
    id,
    studentName: typeof data.studentName === "string" ? data.studentName : "Student",
    trialDate: typeof data.trialDate === "string" ? data.trialDate : null,
    trialTime: typeof data.trialTime === "string" ? data.trialTime : null,
    trialMode: data.trialMode === "offline" ? "offline" as const : "online" as const,
    locationId: typeof data.locationId === "string" ? data.locationId : null,
    locationName: typeof data.locationName === "string" ? data.locationName : "Online",
    status: typeof data.status === "string" ? data.status : "booked",
  };
}

function isManageableBooking(data: DocumentData) {
  const status = getTrimmedString(data.status).toLowerCase();
  return Boolean(getTrimmedString(data.trialDate) && getTrimmedString(data.trialTime)) &&
    !["cancelled", "show", "no-show"].includes(status);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = getTrimmedString(body.action);

    if (action === "request-code") {
      const email = getTrimmedString(body.email).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
        return fail("Enter a valid email address.", 400);
      }

      const challengeRef = adminDb.collection("trialManagementCodes").doc(digest(email));
      const now = Date.now();
      const code = String(randomInt(100000, 1000000));
      const salt = randomBytes(16).toString("hex");
      const codeHash = digest(`${salt}:${email}:${code}`);
      const canSend = await adminDb.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(challengeRef);
        if (now - Number(snapshot.data()?.lastSentAt ?? 0) < RESEND_WAIT_MS) return false;
        transaction.set(challengeRef, {
          email,
          salt,
          codeHash,
          expiresAt: now + CODE_TTL_MS,
          expireAt: new Date(now + CODE_TTL_MS),
          lastSentAt: now,
          attempts: 0,
        });
        return true;
      });

      if (canSend) {
        try {
          await sendTrialBookingManagementCode(email, code);
        } catch (mailError) {
          await challengeRef.delete();
          console.error("Unable to send trial management code:", mailError);
          return fail("Unable to send the code right now. Please try again shortly.", 503);
        }
      }
      return NextResponse.json({
        success: true,
        message: "If a booking matches that email, a verification code has been sent.",
      });
    }

    if (action === "verify-code") {
      const email = getTrimmedString(body.email).toLowerCase();
      const code = getTrimmedString(body.code);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
        return fail("Enter the email address and six-digit code.", 400);
      }

      const challengeRef = adminDb.collection("trialManagementCodes").doc(digest(email));
      const now = Date.now();
      const valid = await adminDb.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(challengeRef);
        const challenge = snapshot.data();
        if (!snapshot.exists || !challenge) return false;
        if (Number(challenge.expiresAt) < now || Number(challenge.attempts) >= MAX_CODE_ATTEMPTS) {
          transaction.delete(challengeRef);
          return false;
        }
        if (!hashesMatch(digest(`${challenge.salt}:${email}:${code}`), String(challenge.codeHash))) {
          transaction.update(challengeRef, { attempts: FieldValue.increment(1) });
          return false;
        }
        transaction.delete(challengeRef);
        return true;
      });
      if (!valid) return fail("The code is invalid or expired. Request a new code and try again.", 400);

      const registrationsCollection = adminDb.collection("freeTrialRegistrations");
      const exactEmailSnapshot = await registrationsCollection
        .where("email", "==", email)
        .limit(50)
        .get();
      const matchingRegistrations = exactEmailSnapshot.empty
        ? (await registrationsCollection.get()).docs.filter((registration) =>
            getTrimmedString(registration.data().email).toLowerCase() === email,
          )
        : exactEmailSnapshot.docs;
      const bookings = matchingRegistrations
        .filter((registration) => isManageableBooking(registration.data()))
        .map((registration) => toBooking(registration.id, registration.data()))
        .sort((a, b) => (b.trialDate ?? "").localeCompare(a.trialDate ?? ""));
      if (bookings.length === 0) return fail("No active trial bookings were found for that email.", 404);

      const token = randomBytes(32).toString("base64url");
      await adminDb.collection("trialManagementSessions").doc(digest(token)).set({
        email,
        expiresAt: now + SESSION_TTL_MS,
        expireAt: new Date(now + SESSION_TTL_MS),
        createdAt: FieldValue.serverTimestamp(),
      });
      return NextResponse.json({ success: true, token, bookings });
    }

    if (action === "reschedule") {
      const token = getTrimmedString(body.token);
      const registrationId = getTrimmedString(body.registrationId);
      if (!token || !registrationId || token.length > 128) {
        return fail("Booking access has expired. Verify your email again.", 401);
      }
      const sessionSnapshot = await adminDb.collection("trialManagementSessions").doc(digest(token)).get();
      const session = sessionSnapshot.data();
      if (!session || Number(session.expiresAt) < Date.now()) {
        return fail("Booking access has expired. Verify your email again.", 401);
      }

      const registrationRef = adminDb.collection("freeTrialRegistrations").doc(registrationId);
      const registrationSnapshot = await registrationRef.get();
      const registration = registrationSnapshot.data();
      if (!registration || getTrimmedString(registration.email).toLowerCase() !== session.email ||
          !isManageableBooking(registration)) {
        return fail("The booking could not be updated.", 404);
      }

      const trialMode = registration.trialMode === "offline" ? "offline" : "online";
      const requestedDate = getTrimmedString(body.trialDate);
      const configuredSlots = await getTrialAvailabilityOverride(trialMode, requestedDate);
      const slotResult = validateSlotFields(body, trialMode, configuredSlots);
      if (!slotResult.ok) return fail(slotResult.message, 400);
      const { date, time } = slotResult.data;
      const oldDate = getTrimmedString(registration.trialDate);
      const oldTime = getTrimmedString(registration.trialTime);

      if (oldDate !== date || oldTime !== time) {
        const newSlotRef = adminDb.collection("trialSlotCounters").doc(slotIdFor(date, time));
        const oldSlotRef = oldDate && oldTime
          ? adminDb.collection("trialSlotCounters").doc(slotIdFor(oldDate, oldTime))
          : null;
        await adminDb.runTransaction(async (transaction) => {
          const currentRegistration = await transaction.get(registrationRef);
          const newSlot = await transaction.get(newSlotRef);
          const oldSlot = oldSlotRef ? await transaction.get(oldSlotRef) : null;
          const latest = currentRegistration.data();
          if (!latest || getTrimmedString(latest.email).toLowerCase() !== session.email ||
              !isManageableBooking(latest) || getTrimmedString(latest.trialDate) !== oldDate ||
              getTrimmedString(latest.trialTime) !== oldTime) {
            throw new Error("BOOKING_CHANGED");
          }
          transaction.set(newSlotRef, {
            date, time, count: Number(newSlot.data()?.count ?? 0) + 1,
            updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true });
          if (oldSlotRef && oldSlot) {
            transaction.set(oldSlotRef, {
              count: Math.max(Number(oldSlot.data()?.count ?? 0) - 1, 0),
              updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true });
          }
          transaction.update(registrationRef, {
            trialDate: date, trialTime: time, status: "reschedule",
            trialConfirmationEmailSentAt: null, reminderSent: false, reminderSentAt: null,
            updatedAt: FieldValue.serverTimestamp(),
          });
        });

        after(async () => {
          try {
            await sendTrialRescheduleEmails({
              studentName: getTrimmedString(registration.studentName) || "Student",
              age: Number(registration.age ?? 0),
              contactNumber: getTrimmedString(registration.contactNumber),
              email: session.email,
              location: getTrimmedString(registration.location),
              trialMode,
              locationName: getTrimmedString(registration.locationName) || "Online",
              trialDate: date,
              trialTime: time,
            });
          } catch (mailError) {
            console.error("Unable to send self-service reschedule email:", mailError);
          }
          try {
            await syncTrialBookingToGoogleCalendar(session.email, registrationId, {
              ...registration,
              trialDate: date,
              trialTime: time,
            });
          } catch (calendarError) {
            console.error("Unable to update Google Calendar trial event:", calendarError instanceof Error ? calendarError.message : "Unknown error");
          }
        });
      }
      return NextResponse.json({ success: true, trialDate: date, trialTime: time });
    }

    return fail("Invalid action.", 400);
  } catch (error) {
    console.error("Trial booking management request failed:", error);
    return fail("Unable to manage this trial booking right now.", 500);
  }
}
