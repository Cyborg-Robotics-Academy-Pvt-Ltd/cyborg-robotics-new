import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";

import { db } from "@/lib/firebase";
import { adminDb } from "@/lib/firebase-admin";

import {
  getTrimmedString,
  slotIdFor,
  validateCoreFields,
  validateManualTrialRequest,
  validateSlotFields,
} from "@/lib/free-trial-validation";
import { getTrialModeFromCoordinates } from "@/lib/trial-location";
import { getTrialAvailabilityOverride } from "@/lib/trial-availability-server";
import {
  createTrialCalendarConnectToken,
  createGoogleAuthorizationUrl,
  exchangeGoogleAuthorizationCode,
  getGoogleCalendarRedirectUri,
  GOOGLE_CALENDAR_SCOPE,
  saveGoogleCalendarConnection,
  sha256,
  syncTrialBookingToGoogleCalendar,
} from "@/lib/google-calendar";
import { syncEnquiryToGoogleSheet } from "@/lib/google-sheets-enquiries";

async function getAutomaticSalesAssignment() {
  try {
    const snapshot = await adminDb.collection("sales").get();
    const activeSales = snapshot.docs.filter(
      (employee) => !["inactive", "pending"].includes(employee.data().status ?? ""),
    );
    if (activeSales.length !== 1) {
      return { assignedTo: null, assignedToName: null, assignedToEmail: null };
    }

    const employee = activeSales[0];
    const data = employee.data();
    const name = [data.name, data.fullName, data.displayName, data.username].find(
      (value) => typeof value === "string" && value.trim(),
    )?.trim() ?? "Sales employee";
    return {
      assignedTo: employee.id,
      assignedToName: name,
      assignedToEmail: typeof data.email === "string" ? data.email : null,
    };
  } catch (error) {
    console.error("Unable to determine sales assignment:", error);
    return { assignedTo: null, assignedToName: null, assignedToEmail: null };
  }
}

/* -------------------------------------------------------------------------- */
/* SIMPLE SERVER CACHE                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Cache is only an optimization.
 *
 * Firestore remains the source of truth.
 *
 * key:
 *   phone:xxxxxxxxxx
 *   email:example@email.com
 *
 * value:
 *   true = already enquired
 *
 * TTL:
 *   5 minutes
 */

type CacheEntry = {
  alreadyEnquired: boolean;
  expiresAt: number;
};

const enquiryCache = new Map<string, CacheEntry>();

const CACHE_TTL = 5 * 60 * 1000;
const PROGRAM_INTEREST_OPTIONS = new Set([
  "Competition",
  "Regular Classes",
  "Regular classes",
  "Diwali workshop",
  "Year Long Course",
  "Year long course",
  "Camp",
  "Workshop",
]);

async function startGoogleCalendarConnection(
  request: Request,
  body: Record<string, unknown>,
) {
  const managementToken = getTrimmedString(body.managementToken);
  const calendarConnectToken = getTrimmedString(body.calendarConnectToken);
  const registrationId = getTrimmedString(body.registrationId);
  if ((!managementToken && !calendarConnectToken) || !registrationId ||
      managementToken.length > 128 || calendarConnectToken.length > 128) {
    return NextResponse.json(
      { success: false, message: "Verify your email again before connecting Calendar." },
      { status: 401 },
    );
  }

  let sessionId: string | null = null;
  let sessionEmail: string | null = null;
  if (managementToken) {
    sessionId = sha256(managementToken);
    const sessionSnapshot = await adminDb.collection("trialManagementSessions").doc(sessionId).get();
    const session = sessionSnapshot.data();
    if (!session || Number(session.expiresAt) < Date.now()) {
      return NextResponse.json(
        { success: false, message: "Booking access expired. Verify your email again." },
        { status: 401 },
      );
    }
    sessionEmail = getTrimmedString(session.email).toLowerCase();
  }

  const registration = await adminDb
    .collection("freeTrialRegistrations")
    .doc(registrationId)
    .get();
  const booking = registration.data();
  if (
    !booking ||
    (sessionEmail && getTrimmedString(booking.email).toLowerCase() !== sessionEmail) ||
    !getTrimmedString(booking.trialDate) ||
    !getTrimmedString(booking.trialTime)
  ) {
    return NextResponse.json(
      { success: false, message: "The trial booking could not be found." },
      { status: 404 },
    );
  }

  let connectTokenId: string | null = null;
  if (calendarConnectToken) {
    connectTokenId = sha256(calendarConnectToken);
    const tokenRef = adminDb.collection("trialCalendarConnectTokens").doc(connectTokenId);
    const consumed = await adminDb.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(tokenRef);
      const tokenData = snapshot.data();
      if (!tokenData || Number(tokenData.expiresAt) < Date.now() ||
          tokenData.registrationId !== registrationId ||
          getTrimmedString(tokenData.email).toLowerCase() !== getTrimmedString(booking.email).toLowerCase()) {
        return false;
      }
      return true;
    });
    if (!consumed) {
      return NextResponse.json(
        { success: false, message: "Calendar setup expired. Submit the booking again to retry." },
        { status: 401 },
      );
    }
  }

  const state = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + 10 * 60 * 1000;
  await adminDb.collection("trialGoogleCalendarStates").doc(sha256(state)).set({
    email: getTrimmedString(booking.email).toLowerCase(),
    registrationId,
    ...(sessionId ? { managementSessionId: sessionId } : {}),
    ...(connectTokenId ? { connectTokenId } : {}),
    expiresAt,
    expireAt: new Date(expiresAt),
  });

  const callbackUrl = getGoogleCalendarRedirectUri();
  const authorizationUrl = createGoogleAuthorizationUrl(state, callbackUrl);
  return NextResponse.json({ success: true, authorizationUrl });
}

/* -------------------------------------------------------------------------- */
/* NORMALIZE CACHE VALUE                                                     */
/* -------------------------------------------------------------------------- */

function normalizeCacheValue(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "");
}

function normalizeStudentName(value: unknown) {
  return getTrimmedString(value).toLowerCase().replace(/\s+/g, " ");
}

function normalizePhone(value: unknown) {
  const digits = getTrimmedString(value).replace(/\D/g, "");
  return digits.slice(-10);
}

async function findMatchingRegistration(studentName: string, phone: string) {
  const nameKey = normalizeStudentName(studentName);
  const phoneKey = normalizePhone(phone);
  if (!nameKey || phoneKey.length !== 10) return null;

  const snapshot = await getDocs(collection(db, "freeTrialRegistrations"));
  return snapshot.docs.find((registration) => {
    const data = registration.data();
    return normalizeStudentName(data.studentName) === nameKey &&
      normalizePhone(data.contactNumber ?? data.phone) === phoneKey;
  }) ?? null;
}

function getNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* GET CACHE                                                                 */
/* -------------------------------------------------------------------------- */

function getCachedEnquiry(key: string) {
  const cached = enquiryCache.get(key);

  if (!cached) {
    return null;
  }

  /* Remove expired cache */

  if (Date.now() > cached.expiresAt) {
    enquiryCache.delete(key);
    return null;
  }

  return cached.alreadyEnquired;
}

/* -------------------------------------------------------------------------- */
/* SET CACHE                                                                 */
/* -------------------------------------------------------------------------- */

function setCachedEnquiry(
  key: string,
  alreadyEnquired: boolean,
) {
  enquiryCache.set(key, {
    alreadyEnquired,
    expiresAt: Date.now() + CACHE_TTL,
  });
}

/* -------------------------------------------------------------------------- */
/* INVALIDATE CACHE                                                          */
/* -------------------------------------------------------------------------- */

function invalidateEnquiryCache(values: string[]) {
  for (const value of values) {
    if (!value) continue;

    const normalized = normalizeCacheValue(value);

    if (!normalized) continue;

    enquiryCache.delete(`phone:${normalized}`);
    enquiryCache.delete(`email:${normalized}`);
  }
}

/* -------------------------------------------------------------------------- */
/* CHECK FIRESTORE FOR EXISTING ENQUIRY                                      */
/* -------------------------------------------------------------------------- */

async function checkExistingEnquiry(
  phone: string,
  email: string,
) {
  const normalizedPhone =
    normalizeCacheValue(phone);

  const normalizedEmail =
    normalizeCacheValue(email);

  /* ---------------------------------------------------------------------- */
  /* PHONE CACHE                                                            */
  /* ---------------------------------------------------------------------- */

  if (normalizedPhone) {
    const cachedPhone = getCachedEnquiry(
      `phone:${normalizedPhone}`,
    );

    if (cachedPhone === true) {
      return true;
    }
  }

  /* ---------------------------------------------------------------------- */
  /* EMAIL CACHE                                                            */
  /* ---------------------------------------------------------------------- */

  if (normalizedEmail) {
    const cachedEmail = getCachedEnquiry(
      `email:${normalizedEmail}`,
    );

    if (cachedEmail === true) {
      return true;
    }
  }

  /* ---------------------------------------------------------------------- */
  /* FIRESTORE PHONE CHECK                                                  */
  /* ---------------------------------------------------------------------- */

  if (normalizedPhone) {
    const phoneQuery = query(
      collection(
        db,
        "freeTrialRegistrations",
      ),
      where("phone", "==", phone),
      limit(1),
    );

    const phoneSnapshot =
      await getDocs(phoneQuery);

    if (!phoneSnapshot.empty) {
      setCachedEnquiry(
        `phone:${normalizedPhone}`,
        true,
      );

      if (normalizedEmail) {
        setCachedEnquiry(
          `email:${normalizedEmail}`,
          true,
        );
      }

      return true;
    }
  }

  /* ---------------------------------------------------------------------- */
  /* FIRESTORE EMAIL CHECK                                                  */
  /* ---------------------------------------------------------------------- */

  if (normalizedEmail) {
    const emailQuery = query(
      collection(
        db,
        "freeTrialRegistrations",
      ),
      where("email", "==", email),
      limit(1),
    );

    const emailSnapshot =
      await getDocs(emailQuery);

    if (!emailSnapshot.empty) {
      setCachedEnquiry(
        `email:${normalizedEmail}`,
        true,
      );

      if (normalizedPhone) {
        setCachedEnquiry(
          `phone:${normalizedPhone}`,
          true,
        );
      }

      return true;
    }
  }

  /* ---------------------------------------------------------------------- */
  /* NOTHING FOUND                                                          */
  /* ---------------------------------------------------------------------- */

  if (normalizedPhone) {
    setCachedEnquiry(
      `phone:${normalizedPhone}`,
      false,
    );
  }

  if (normalizedEmail) {
    setCachedEnquiry(
      `email:${normalizedEmail}`,
      false,
    );
  }

  return false;
}

/* -------------------------------------------------------------------------- */
/* POST                                                                       */
/* -------------------------------------------------------------------------- */

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  let isCalendarConnection = false;

  try {
    console.log("🔥 FREE TRIAL API HIT");

    body = await req.json();
    isCalendarConnection = body.action === "connect-google-calendar";

    if (body.action === "connect-google-calendar") {
      return await startGoogleCalendarConnection(req, body);
    }

    console.log(
      "📦 RECEIVED DATA:",
      body,
    );

    /* ====================================================================== */
    /* 1. VALIDATE CORE FIELDS                                                */
    /* ====================================================================== */

    const coreResult =
      validateCoreFields(body);

    if (!coreResult.ok) {
      console.error(
        "❌ Core validation failed:",
        coreResult.message,
      );

      return NextResponse.json(
        {
          success: false,
          message: coreResult.message,
        },
        {
          status: 400,
        },
      );
    }

    const core = coreResult.data;
    const programInterest = getTrimmedString(body.programInterest);
    if (!PROGRAM_INTEREST_OPTIONS.has(programInterest)) {
      return NextResponse.json(
        { success: false, message: "Please select a valid program of interest." },
        { status: 400 },
      );
    }

    /* ====================================================================== */
    /* 2. GET USER LOCATION                                                   */
    /* ====================================================================== */

    const userLocation =
      getTrimmedString(
        body.location ??
          body.userLocation,
      );

    console.log(
      "📍 USER LOCATION:",
      userLocation,
    );

    if (!userLocation) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Please enter your location.",
        },
        {
          status: 400,
        },
      );
    }

    /* ====================================================================== */
    /* 3. CALCULATE TRIAL MODE FROM LOCATION                                  */
    /* ====================================================================== */

    const latitude = getNumber(body.latitude ?? body.locationLat);
    const longitude = getNumber(body.longitude ?? body.locationLng);

    if (latitude === null || longitude === null) {
      return NextResponse.json(
        {
          success: false,
          message: "Please wait for your location to be verified.",
        },
        { status: 400 },
      );
    }

    const locationResult = getTrialModeFromCoordinates(latitude, longitude);

    console.log(
      "🏫 TRIAL CENTER:",
      locationResult.locationName,
    );

    /* ====================================================================== */
    /* 4. CHECK ALREADY ENQUIRED                                              */
    /* ====================================================================== */

    const phone =
      getTrimmedString(
        body.phone ??
          (core as Record<string, unknown>)
            .phone,
      );

    const email =
      getTrimmedString(
        body.email ??
          (core as Record<string, unknown>)
            .email,
      );

    console.log(
      "📞 CHECKING PHONE:",
      phone,
    );

    console.log(
      "📧 CHECKING EMAIL:",
      email,
    );

    const matchingRegistration = await findMatchingRegistration(core.studentName, core.contactNumber);
    const alreadyEnquired = Boolean(matchingRegistration && matchingRegistration.data().status !== "incomplete");

    if (alreadyEnquired) {
      console.log(
        "⚠️ USER ALREADY ENQUIRED",
      );

      return NextResponse.json(
        {
          success: false,

          alreadyEnquired: true,

          status: "already_enquired",

          trialMode:
            locationResult.trialMode,

          locationId:
            locationResult.locationId,

          locationName:
            locationResult.locationName,

          message:
            "You have already enquired for a free trial.",
        },
        {
          status: 409,
        },
      );
    }

    /* ====================================================================== */
    /* 5. CHECK SLOT                                                          */
    /* ====================================================================== */

    const hasSlot =
      getTrimmedString(
        body.trialDate,
      ).length > 0 &&
      getTrimmedString(
        body.trialTime,
      ).length > 0;

    const today =
      new Date()
        .toISOString()
        .split("T")[0];

    const preferredCenter =
      body.preferredCenter === "kalyani-nagar" ||
      body.preferredCenter === "unable-to-visit-hq"
        ? body.preferredCenter
        : null;
    const salesAssignment = await getAutomaticSalesAssignment();

    /* ====================================================================== */
    /* STEP 1 - SAVE INCOMPLETE LEAD                                          */
    /* ====================================================================== */

    if (!hasSlot) {
      const manualScheduleResult = validateManualTrialRequest(body);
      if (!manualScheduleResult.ok) {
        return NextResponse.json(
          { success: false, message: manualScheduleResult.message },
          { status: 400 },
        );
      }

    const registrationRef = matchingRegistration
      ? doc(db, "freeTrialRegistrations", matchingRegistration.id)
      : doc(collection(db, "freeTrialRegistrations"));

      const registrationData = {
        ...core,

        programInterest,

        referralSource: getTrimmedString(body.referralSource),

        /* User entered location */

        location: userLocation,

        /* ALWAYS KALYANI NAGAR */

        trialMode:
          locationResult.trialMode,

        locationId:
          locationResult.locationId,

        locationName:
          locationResult.locationName,

        preferredCenter,

        trialDate: null,

        trialTime: null,

        requestedTrialDate: manualScheduleResult.requestedTrialDate,

        requestedTrialTime: manualScheduleResult.requestedTrialTime,

        status: "incomplete",

        nextFollowUpDate: null,

        ...salesAssignment,

        remark: matchingRegistration?.data().remark ?? "",

        source: "website",

        createdFrom:
          "free-trial-page",

        dateOfRegistration:
          today,

        ...(matchingRegistration ? {} : { createdAt: serverTimestamp() }),
      };

      console.log(
        "💾 INCOMPLETE LEAD:",
        {
          id: registrationRef.id,
          ...registrationData,
        },
      );

      await setDoc(registrationRef, registrationData, { merge: Boolean(matchingRegistration) });
      try {
        const saved = await adminDb.collection("freeTrialRegistrations").doc(registrationRef.id).get();
        await syncEnquiryToGoogleSheet(registrationRef.id, saved.data() ?? registrationData);
      } catch {
        console.error("Unable to sync website enquiry to Google Sheets.");
      }

      /* -------------------------------------------------------------------- */
      /* CACHE USER AS ALREADY ENQUIRED                                      */
      /* -------------------------------------------------------------------- */

      if (phone) {
        setCachedEnquiry(
          `phone:${normalizeCacheValue(phone)}`,
          true,
        );
      }

      if (email) {
        setCachedEnquiry(
          `email:${normalizeCacheValue(email)}`,
          true,
        );
      }

      return NextResponse.json(
        {
          success: true,

          alreadyEnquired: false,

          id: registrationRef.id,

          status: "incomplete",

          trialMode:
            locationResult.trialMode,

          locationId:
            locationResult.locationId,

          locationName:
            locationResult.locationName,

          message:
            "Lead captured.",
        },
        {
          status: 201,
        },
      );
    }

    /* ====================================================================== */
    /* STEP 2 - VALIDATE SLOT                                                 */
    /* ====================================================================== */

    const submittedDate = getTrimmedString(body.trialDate);
    const configuredSlots =
      await getTrialAvailabilityOverride(
        locationResult.trialMode,
        submittedDate,
      );
    const slotResult =
      validateSlotFields(body, locationResult.trialMode, configuredSlots);

    if (!slotResult.ok) {
      console.error(
        "❌ Slot validation failed:",
        slotResult.message,
      );

      return NextResponse.json(
        {
          success: false,
          message:
            slotResult.message,
        },
        {
          status: 400,
        },
      );
    }

    const {
      date,
      time,
    } = slotResult.data;

    /* ====================================================================== */
    /* 6. SLOT ID                                                             */
    /* ====================================================================== */

    const slotId =
      slotIdFor(
        date,
        time,
      );

    const slotRef =
      doc(
        db,
        "trialSlotCounters",
        slotId,
      );

    /* ====================================================================== */
    /* 7. REGISTRATION REF                                                    */
    /* ====================================================================== */

    const registrationRef = matchingRegistration
      ? doc(db, "freeTrialRegistrations", matchingRegistration.id)
      : doc(collection(db, "freeTrialRegistrations"));

    /* ====================================================================== */
    /* 8. REGISTRATION DATA                                                   */
    /* ====================================================================== */

    const registrationData = {
      ...core,

      programInterest,

      referralSource: getTrimmedString(body.referralSource),

      /* User entered location */

      location: userLocation,

      /* ALWAYS KALYANI NAGAR */

      trialMode:
        locationResult.trialMode,

      locationId:
        locationResult.locationId,

      locationName:
        locationResult.locationName,

      preferredCenter,

      trialDate: date,

      bookingOrigin: "direct",

      trialTime: time,

      status: "booked",

      nextFollowUpDate: null,

      ...salesAssignment,

      remark: "",

      source: "website",

      createdFrom:
        "free-trial-page",

      dateOfRegistration:
        today,

      ...(matchingRegistration ? {} : { createdAt: serverTimestamp() }),
    };

    console.log(
      "💾 DATA GOING TO FIRESTORE:",
      {
        documentId:
          registrationRef.id,

        ...registrationData,
      },
    );

    /* ====================================================================== */
    /* 9. SLOT COUNT + REGISTRATION                                          */
    /* ====================================================================== */

    await runTransaction(
      db,
      async (transaction) => {
        const slotSnap =
          await transaction.get(
            slotRef,
          );

        const currentCount =
          slotSnap.exists()
            ? slotSnap.data()
                .count ?? 0
            : 0;

        console.log(
          "📊 CURRENT SLOT COUNT:",
          currentCount,
        );

        /* -------------------------------------------------------------- */
        /* UPDATE SLOT COUNTER                                             */
        /* -------------------------------------------------------------- */

        transaction.set(
          slotRef,
          {
            date,

            time,

            count:
              currentCount + 1,

            updatedAt:
              serverTimestamp(),
          },
          {
            merge: true,
          },
        );

        /* -------------------------------------------------------------- */
        /* SAVE REGISTRATION                                               */
        /* -------------------------------------------------------------- */

        transaction.set(
          registrationRef,
          registrationData,
        );
      },
    );

    try {
      const saved = await adminDb.collection("freeTrialRegistrations").doc(registrationRef.id).get();
      await syncEnquiryToGoogleSheet(registrationRef.id, saved.data() ?? registrationData);
    } catch {
      console.error("Unable to sync website enquiry to Google Sheets.");
    }

    /* ====================================================================== */
    /* 10. UPDATE CACHE                                                       */
    /* ====================================================================== */

    if (phone) {
      setCachedEnquiry(
        `phone:${normalizeCacheValue(phone)}`,
        true,
      );
    }

    if (email) {
      setCachedEnquiry(
        `email:${normalizeCacheValue(email)}`,
        true,
      );
    }

    console.log(
      "✅ FIRESTORE DATA SAVED:",
      registrationRef.id,
    );

    /* ====================================================================== */
    /* SUCCESS                                                                */
    /* ====================================================================== */

    return NextResponse.json(
      {
        success: true,

        alreadyEnquired: false,

        id: registrationRef.id,

        calendarConnectToken: registrationData.status === "booked" &&
          getTrimmedString(registrationData.trialDate) && getTrimmedString(registrationData.trialTime)
          ? await createTrialCalendarConnectToken(registrationRef.id, core.email)
          : null,

        status: "new",

        trialMode:
          locationResult.trialMode,

        locationId:
          locationResult.locationId,

        locationName:
          locationResult.locationName,

        message:
          "Trial registration saved successfully.",
      },
      {
        status: 201,
      },
    );
  } catch (error) {
    if (isCalendarConnection) body = {};
    /* ====================================================================== */
    /* GENERAL ERROR                                                          */
    /* ====================================================================== */

    console.error(
      "❌ FREE TRIAL REGISTRATION ERROR:",
      error,
    );

    console.error(
      "❌ FAILED REQUEST DATA:",
      body,
    );

    return NextResponse.json(
      {
        success: false,

        alreadyEnquired: false,

        message:
          "Unable to save registration. Please try again.",
      },
      {
        status: 500,
      },
    );
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const state = url.searchParams.get("state") ?? "";
  const redirect = (status: string) => {
    const destination = new URL("/free-trial", url.origin);
    destination.searchParams.set("calendar", status);
    return NextResponse.redirect(destination);
  };

  if (!state || state.length > 128) return redirect("error");

  try {
    const stateRef = adminDb.collection("trialGoogleCalendarStates").doc(sha256(state));
    const savedState = await adminDb.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(stateRef);
      const data = snapshot.data();
      transaction.delete(stateRef);
      if (!data || Number(data.expiresAt) < Date.now()) return null;
      return data;
    });
    if (!savedState) return redirect("error");
    if (url.searchParams.has("error")) return redirect("cancelled");

    if (savedState.managementSessionId) {
      const sessionSnapshot = await adminDb.collection("trialManagementSessions")
        .doc(String(savedState.managementSessionId)).get();
      const session = sessionSnapshot.data();
      if (!session || Number(session.expiresAt) < Date.now()) return redirect("error");
    } else if (!savedState.connectTokenId) {
      return redirect("error");
    }

    const registrationId = String(savedState.registrationId);
    const registrationSnapshot = await adminDb.collection("freeTrialRegistrations").doc(registrationId).get();
    const registration = registrationSnapshot.data();
    const email = String(savedState.email);
    if (!registration || getTrimmedString(registration.email).toLowerCase() !== email) return redirect("error");

    const code = url.searchParams.get("code");
    if (!code) return redirect("error");
    const callbackUrl = getGoogleCalendarRedirectUri();
    const tokens = await exchangeGoogleAuthorizationCode(code, callbackUrl);
    if (tokens.scope && !tokens.scope.split(" ").includes(GOOGLE_CALENDAR_SCOPE)) return redirect("error");
    await saveGoogleCalendarConnection(email, tokens.refresh_token);
    await syncTrialBookingToGoogleCalendar(email, registrationId, registration);
    return redirect("connected");
  } catch (error) {
    console.error("Google Calendar connection failed:", error instanceof Error ? error.message : "Unknown error");
    return redirect("error");
  }
}
