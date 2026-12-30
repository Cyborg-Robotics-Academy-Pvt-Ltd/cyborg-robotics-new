import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth } from "@/lib/firebase-admin";

import { adminDb } from "@/lib/firebase-admin";
import {
  EnquireFormAccessError,
  requireEnquireFormEditor,
} from "@/lib/enquire-form-access";
import { OFFLINE_CENTERS } from "@/app/enquire-form/constants";
import { syncEnquiryToGoogleSheet } from "@/lib/google-sheets-enquiries";
import { getTrialModeFromLocation } from "@/lib/trial-location";

export const runtime = "nodejs";

const EDITABLE_FIELDS = new Set([
  "studentName",
  "age",
  "contactNumber",
  "email",
  "trialDate",
  "trialTime",
  "trialMeetingLink",
  "location",
  "programInterest",
  "referralSource",
  "trialMode",
  "locationId",
  "locationName",
  "salesSelectedCenter",
  "status",
  "remark",
  "counsellorRemark",
  "leadTemp",
  "nextFollowUpDate",
  "followUpHistory",
  "leadOutcome",
  "closeRemark",
]);

const STRING_FIELDS = new Set([
  "studentName",
  "contactNumber",
  "email",
  "trialDate",
  "trialTime",
  "trialMeetingLink",
  "location",
  "programInterest",
  "referralSource",
  "trialMode",
  "locationName",
  "status",
  "remark",
  "counsellorRemark",
  "leadTemp",
  "nextFollowUpDate",
  "leadOutcome",
  "closeRemark",
]);

const FIELD_OPTIONS: Record<string, Set<string>> = {
  trialMode: new Set(["online", "offline"]),
  salesSelectedCenter: new Set(OFFLINE_CENTERS.map((center) => center.id)),
  status: new Set(["", "booked", "show", "no-show", "reschedule", "cancelled"]),
  leadTemp: new Set(["", "hot", "warm", "cold"]),
  leadOutcome: new Set(["", "opened", "closed", "nurture", "later", "joined"]),
};

function isValidUpdate(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;

  const entries = Object.entries(value);
  if (entries.length === 0) return false;

  return entries.every(([field, fieldValue]) => {
    if (!EDITABLE_FIELDS.has(field)) return false;
    if (field === "salesSelectedCenter") {
      return (
        fieldValue === null ||
        (typeof fieldValue === "string" &&
          FIELD_OPTIONS.salesSelectedCenter.has(fieldValue))
      );
    }
    if (STRING_FIELDS.has(field)) {
      if (field === "trialMeetingLink") {
        if (typeof fieldValue !== "string" || fieldValue.length > 2048) return false;
        if (!fieldValue) return true;
        try {
          const url = new URL(fieldValue);
          return url.protocol === "https:" || url.protocol === "http:";
        } catch {
          return false;
        }
      }
      return (
        typeof fieldValue === "string" &&
        (!FIELD_OPTIONS[field] || FIELD_OPTIONS[field].has(fieldValue))
      );
    }
    if (field === "age") {
      return typeof fieldValue === "number" && Number.isFinite(fieldValue);
    }
    if (field === "locationId") {
      return fieldValue === null || typeof fieldValue === "string";
    }
    return field === "followUpHistory" && Array.isArray(fieldValue);
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireEnquireFormEditor(request);

    const updates: unknown = await request.json();
    if (!isValidUpdate(updates)) {
      return NextResponse.json(
        { success: false, message: "Invalid enquiry updates." },
        { status: 400 },
      );
    }
    if (actor.role === "marketing") {
      return NextResponse.json(
        { success: false, message: "Marketing accounts have read-only access." },
        { status: 403 },
      );
    }
    if (Object.hasOwn(updates, "trialMode") && actor.role !== "admin") {
      return NextResponse.json(
        { success: false, message: "Only admins can update trial type." },
        { status: 403 },
      );
    }
    if (
      actor.role === "trainer" &&
      (Object.keys(updates).length !== 1 || !Object.hasOwn(updates, "status"))
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Trainers can only update trial status.",
        },
        { status: 403 },
      );
    }

    const normalizedUpdates: Record<string, unknown> = { ...updates };
    if (typeof normalizedUpdates.location === "string" && !Object.hasOwn(normalizedUpdates, "trialMode")) {
      const locationResult = getTrialModeFromLocation(normalizedUpdates.location);
      normalizedUpdates.trialMode = locationResult.trialMode;
      normalizedUpdates.locationId = locationResult.locationId;
      normalizedUpdates.locationName = normalizedUpdates.location ? locationResult.locationName : "";
    }

    const { id } = await params;
    const registration = adminDb.collection("freeTrialRegistrations").doc(id);
    const snapshot = await registration.get();
    if (!snapshot.exists) {
      return NextResponse.json(
        { success: false, message: "Enquiry not found." },
        { status: 404 },
      );
    }

    const shouldResetTrialEmailSentAt = [
      "age",
      "email",
      "trialDate",
      "trialMode",
      "trialTime",
    ].some((field) => Object.hasOwn(normalizedUpdates, field));

    const existingData = snapshot.data();
    const trackedFields = [
      "trialDate",
      "trialTime",
      "status",
      "counsellorRemark",
      "leadTemp",
      "nextFollowUpDate",
      "leadOutcome",
      "closeRemark",
    ];
    const user = await adminAuth.getUser(actor.uid).catch(() => null);
    const actorName =
      user?.displayName?.trim() || user?.email?.split("@")[0] || actor.uid;
    const changedFields = trackedFields
      .filter((field) => Object.hasOwn(normalizedUpdates, field))
      .filter((field) => (existingData?.[field] ?? "") !== (normalizedUpdates[field] ?? ""))
      .map((field) => ({
        id: crypto.randomUUID(),
        field,
        oldValue: existingData?.[field] ?? "",
        newValue: normalizedUpdates[field] ?? "",
        createdAt: new Date().toISOString(),
        updatedBy: actorName,
        updatedByEmail: user?.email || "",
      }));
    const isFirstTrialBooking =
      Object.hasOwn(normalizedUpdates, "trialDate") &&
      typeof normalizedUpdates.trialDate === "string" &&
      normalizedUpdates.trialDate.length > 0 &&
      !existingData?.trialDate;

    await registration.update({
      ...normalizedUpdates,
      ...(isFirstTrialBooking
        ? {
            bookingOrigin:
              Array.isArray(existingData?.followUpHistory) &&
              existingData.followUpHistory.length > 0
                ? "follow-up"
                : "direct",
          }
        : {}),
      ...(shouldResetTrialEmailSentAt
        ? { trialConfirmationEmailSentAt: null }
        : {}),
      ...(changedFields.length
        ? { activityHistory: FieldValue.arrayUnion(...changedFields) }
        : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });

    try {
      const updated = await registration.get();
      await syncEnquiryToGoogleSheet(id, updated.data() ?? {});
    } catch {
      console.error("Unable to sync updated enquiry to Google Sheets.");
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof EnquireFormAccessError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status },
      );
    }

    console.error("Unable to update enquiry:", error);
    const errorCode =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : "";
    return NextResponse.json(
      {
        success: false,
        message: errorCode
          ? `Unable to update the enquiry (server error ${errorCode}).`
          : "Unable to update the enquiry.",
      },
      { status: 500 },
    );
  }
}
