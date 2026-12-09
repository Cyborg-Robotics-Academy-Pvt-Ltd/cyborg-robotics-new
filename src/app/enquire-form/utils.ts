import {
  AVATAR_SHADES,
  LEAD_OUTCOME_OPTIONS,
  LEAD_OUTCOME_STYLES,
  LEAD_TEMP_OPTIONS,
  LEAD_TEMP_STYLES,
  OFFLINE_CENTERS,
  STATUS_OPTIONS,
  STATUS_STYLES,
} from "./constants";
import { CenterFilter, LocationType, TrialRegistration } from "./types";

export function isEnquiryFromToday(
  createdAt: number,
  dateOfRegistration?: string,
): boolean {
  let createdDate = createdAt > 0 ? new Date(createdAt) : null;

  if ((!createdDate || Number.isNaN(createdDate.getTime())) && dateOfRegistration) {
    const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfRegistration);
    const dmyDate = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(dateOfRegistration);
    if (isoDate) {
      createdDate = new Date(+isoDate[1], +isoDate[2] - 1, +isoDate[3]);
    } else if (dmyDate) {
      createdDate = new Date(+dmyDate[3], +dmyDate[2] - 1, +dmyDate[1]);
    }
  }

  if (!createdDate || Number.isNaN(createdDate.getTime())) return false;

  const today = new Date();

  return (
    createdDate.getFullYear() === today.getFullYear() &&
    createdDate.getMonth() === today.getMonth() &&
    createdDate.getDate() === today.getDate()
  );
}

/* =========================================================
   LOCATION HELPERS
========================================================= */

export function normalizeLocation(value: string = "") {
  return value
    .toLowerCase()
    .trim()
    .replace(/[,\-_/]+/g, " ")
    .replace(/\s+/g, " ");
}

/**
 * Calculate mode from location.
 *
 * Kalyani Nagar -> Offline
 * Kharadi       -> Offline
 * Magarpatta    -> Offline
 * Anything else -> Online
 */
export function getTrialModeFromLocation(location: string) {
  const normalizedLocation = normalizeLocation(location);

  const center = OFFLINE_CENTERS.find((center) =>
    center.keywords.some((keyword) =>
      normalizedLocation.includes(normalizeLocation(keyword)),
    ),
  );

  if (!center) {
    return {
      trialMode: "online" as const,
      locationId: null,
      locationName: "",
    };
  }

  return {
    trialMode: "offline" as const,
    locationId: center.id,
    locationName: center.name,
  };
}

/* =========================================================
   MODE HELPER
========================================================= */

export function getLocationType(registration: TrialRegistration): LocationType {
  return registration.trialMode === "offline" ? "offline" : "online";
}

export function getRegistrationCenter(
  registration: TrialRegistration,
): Exclude<CenterFilter, "all"> | "unable-to-visit-hq" | null {
  if (registration.preferredCenter === "unable-to-visit-hq") {
    return "unable-to-visit-hq";
  }

  const centerIds = [
    "kalyani-nagar-pune",
    "kharadi-pune",
    "magarpatta-pune",
  ] as const;
  const isCenterId = (
    value: string,
  ): value is (typeof centerIds)[number] =>
    centerIds.some((centerId) => centerId === value);

  if (
    registration.salesSelectedCenter &&
    isCenterId(registration.salesSelectedCenter)
  ) {
    return registration.salesSelectedCenter;
  }

  if (registration.preferredCenter === "kalyani-nagar") {
    return "kalyani-nagar-pune";
  }

  const locationCenter = OFFLINE_CENTERS.find((center) =>
    center.keywords.some((keyword) =>
      normalizeLocation(registration.location).includes(
        normalizeLocation(keyword),
      ),
    ),
  );
  if (locationCenter && isCenterId(locationCenter.id)) {
    return locationCenter.id;
  }

  const registeredCenter = OFFLINE_CENTERS.find(
    (center) =>
      center.id === registration.locationId ||
      normalizeLocation(registration.locationName).includes(
        normalizeLocation(center.name.replace(", Pune", "")),
      ),
  );
  return registeredCenter && isCenterId(registeredCenter.id)
    ? registeredCenter.id
    : null;
}

/* =========================================================
   DISPLAY LOCATION
========================================================= */

/**
 * IMPORTANT:
 *
 * Location and Mode are two different things.
 *
 * Location:
 *   Show actual location entered by user.
 *
 * Mode:
 *   Show Online / Offline.
 *
 * Offline:
 *   Prefer backend center name.
 *
 * Online:
 *   Show actual entered location.
 */
export function getDisplayLocation(registration: TrialRegistration): string {
  const userLocation = registration.location?.trim();

  const mode = getLocationType(registration);

  /**
   * OFFLINE
   *
   * Example:
   * location = "Kalyani"
   * locationName = "Kalyani Nagar, Pune"
   *
   * Display:
   * Kalyani Nagar, Pune
   */
  if (mode === "offline") {
    return registration.locationName?.trim() || userLocation || "Offline";
  }

  /**
   * ONLINE
   *
   * Example:
   * location = "Wagholi, Pune"
   *
   * Display:
   * Wagholi, Pune
   *
   * NOT "Online".
   */
  return userLocation || "Location not provided";
}

/* =========================================================
   STYLE LOOKUPS
========================================================= */

export function statusStyle(status: string) {
  return STATUS_STYLES[status?.toLowerCase()] ?? STATUS_STYLES.booked;
}

export function leadTempStyle(value: string) {
  return LEAD_TEMP_STYLES[value?.toLowerCase()] ?? LEAD_TEMP_STYLES.warm;
}

export function leadOutcomeStyle(value: string) {
  return LEAD_OUTCOME_STYLES[value?.toLowerCase()] ?? LEAD_OUTCOME_STYLES.opened;
}

export function avatarShade(name: string) {
  const sum = name?.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0) ?? 0;

  return AVATAR_SHADES[sum % AVATAR_SHADES.length];
}

export function initials(name: string) {
  return (
    name
      ?.split(" ")
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

/* =========================================================
   LABEL LOOKUPS (value -> display label)
========================================================= */

export function statusLabel(value?: string) {
  if (!value || value === "incomplete" || value === "not-booked") return "Not booked";
  return STATUS_OPTIONS.find((o) => o.value === value)?.label ?? "Booked";
}

export function leadTempLabel(value?: string) {
  return LEAD_TEMP_OPTIONS.find((o) => o.value === value)?.label ?? "Warm";
}

export function leadOutcomeLabel(value?: string) {
  return LEAD_OUTCOME_OPTIONS.find((o) => o.value === value)?.label ?? "Opened";
}

/* =========================================================
   DATE HELPERS
========================================================= */

/**
 * Local-date <-> "YYYY-MM-DD" helpers for the
 * calendar filter pickers.
 *
 * Deliberately avoids `toISOString()` (UTC-based,
 * can roll the date back a day for IST users).
 */
export function dateToYMD(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function ymdToDate(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;

  const [year, month, day] = value.split("-").map(Number);

  return new Date(year, month - 1, day);
}

export function formatYMDDisplay(value: string): string {
  const date = ymdToDate(value);

  if (!date) return value;

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatTrialTime(value: string): string {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value.trim());
  if (!match) return value;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return value;

  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatTrialScheduleRemark(value: string): string {
  return value.replace(
    /Requested trial schedule:\s*(\d{4}-\d{2}-\d{2})\s+at\s+(\d{1,2}:\d{2}(?::\d{2})?)\.?/i,
    (_match, date: string, time: string) =>
      `Requested trial schedule: ${formatYMDDisplay(date)} at ${formatTrialTime(time)}.`,
  );
}
