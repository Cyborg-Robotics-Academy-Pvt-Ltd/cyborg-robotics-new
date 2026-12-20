import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { adminDb } from "@/lib/firebase-admin";

export const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events.owned";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

type GoogleTokenResponse = {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
};

type StoredRefreshToken = {
  encryptedRefreshToken: string;
  refreshTokenIv: string;
  refreshTokenTag: string;
};

export type GoogleCalendarBooking = {
  studentName?: unknown;
  trialDate?: unknown;
  trialTime?: unknown;
  trialMode?: unknown;
  location?: unknown;
  locationName?: unknown;
  meetingLink?: unknown;
};

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function createTrialCalendarConnectToken(registrationId: string, email: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + 15 * 60 * 1000;
  try {
    await adminDb.collection("trialCalendarConnectTokens").doc(sha256(token)).set({
      registrationId,
      email: email.toLowerCase(),
      expiresAt,
      expireAt: new Date(expiresAt),
    });
    return token;
  } catch (error) {
    console.error("Unable to issue a trial Calendar connection token:", error instanceof Error ? error.message : "Unknown error");
    return null;
  }
}

function getCredentials() {
  const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
  const encryptionSecret = process.env.GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY;
  if (!clientId || !clientSecret || !encryptionSecret) {
    throw new Error("Google Calendar is not configured.");
  }
  const key = Buffer.from(encryptionSecret, "base64");
  if (key.length !== 32) {
    throw new Error("Google Calendar token encryption key must be 32 bytes encoded as base64.");
  }
  return { clientId, clientSecret, key };
}

export function createGoogleAuthorizationUrl(state: string, redirectUri: string) {
  const { clientId } = getCredentials();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_CALENDAR_SCOPE);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", state);
  return url.toString();
}

export function getGoogleCalendarRedirectUri() {
  const redirectUri = process.env.GOOGLE_CALENDAR_REDIRECT_URI;
  if (!redirectUri) throw new Error("Google Calendar redirect URI is not configured.");
  return redirectUri;
}

export async function exchangeGoogleAuthorizationCode(code: string, redirectUri: string) {
  const { clientId, clientSecret } = getCredentials();
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Google authorization could not be completed.");
  return (await response.json()) as GoogleTokenResponse;
}

export async function saveGoogleCalendarConnection(email: string, refreshToken?: string) {
  const connectionRef = adminDb.collection("googleCalendarConnections").doc(sha256(email.toLowerCase()));
  const values: Record<string, string> = { connectedAt: new Date().toISOString() };
  if (refreshToken) {
    const { key } = getCredentials();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([
      cipher.update(refreshToken, "utf8"),
      cipher.final(),
    ]);
    values.encryptedRefreshToken = encrypted.toString("base64");
    values.refreshTokenIv = iv.toString("base64");
    values.refreshTokenTag = cipher.getAuthTag().toString("base64");
  } else if (!(await connectionRef.get()).exists) {
    throw new Error("Google did not provide a refresh token.");
  }
  await connectionRef.set(values, { merge: true });
}

function decryptRefreshToken(data: StoredRefreshToken) {
  const { key } = getCredentials();
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(data.refreshTokenIv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(data.refreshTokenTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(data.encryptedRefreshToken, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

async function getCalendarAccessToken(email: string) {
  const connectionRef = adminDb.collection("googleCalendarConnections").doc(sha256(email.toLowerCase()));
  const connection = await connectionRef.get();
  const data = connection.data() as (StoredRefreshToken | undefined);
  if (!data?.encryptedRefreshToken || !data.refreshTokenIv || !data.refreshTokenTag) return null;

  const { clientId, clientSecret } = getCredentials();
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: decryptRefreshToken(data),
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Google Calendar authorization has expired.");
  const token = (await response.json()) as GoogleTokenResponse;
  return token.access_token ?? null;
}

function getEventBody(booking: GoogleCalendarBooking) {
  const trialDate = typeof booking.trialDate === "string" ? booking.trialDate : "";
  const trialTime = typeof booking.trialTime === "string" ? booking.trialTime : "";
  const studentName = typeof booking.studentName === "string" ? booking.studentName : "Student";
  const start = new Date(`${trialDate}T${trialTime}:00+05:30`);
  if (!trialDate || !trialTime || Number.isNaN(start.getTime())) {
    throw new Error("Trial schedule is invalid.");
  }
  const end = new Date(start.getTime() + 45 * 60 * 1000);
  const location = booking.trialMode === "offline"
    ? (typeof booking.locationName === "string" ? booking.locationName : "Cyborg Robotics Academy")
    : "Online";
  const meetingLink = typeof booking.meetingLink === "string" ? booking.meetingLink : "";

  return {
    summary: `Cyborg Robotics Free Trial — ${studentName}`,
    description: meetingLink
      ? `Cyborg Robotics Academy free trial class.\nJoin online: ${meetingLink}`
      : "Cyborg Robotics Academy free trial class.",
    location,
    start: { dateTime: start.toISOString(), timeZone: "Asia/Kolkata" },
    end: { dateTime: end.toISOString(), timeZone: "Asia/Kolkata" },
    reminders: {
      useDefault: false,
      overrides: [
        { method: "email", minutes: 60 },
        { method: "popup", minutes: 15 },
      ],
    },
  };
}

export async function syncTrialBookingToGoogleCalendar(
  email: string,
  registrationId: string,
  booking: GoogleCalendarBooking,
) {
  const accessToken = await getCalendarAccessToken(email);
  if (!accessToken) return false;

  const eventRef = adminDb
    .collection("googleCalendarConnections")
    .doc(sha256(email.toLowerCase()))
    .collection("events")
    .doc(registrationId);
  const savedEvent = await eventRef.get();
  const eventId = savedEvent.data()?.eventId;
  const eventBody = getEventBody(booking);

  let response: Response;
  if (typeof eventId === "string" && eventId) {
    response = await fetch(`${GOOGLE_EVENTS_URL}/${encodeURIComponent(eventId)}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(eventBody),
      cache: "no-store",
    });
    if (response.status === 404 || response.status === 410) {
      response = await insertCalendarEvent(accessToken, eventBody);
    }
  } else {
    response = await insertCalendarEvent(accessToken, eventBody);
  }

  if (!response.ok) throw new Error("Google Calendar could not save the trial event.");
  const event = (await response.json()) as { id?: string };
  if (!event.id) throw new Error("Google Calendar did not return an event ID.");
  await eventRef.set({ eventId: event.id, updatedAt: new Date().toISOString() }, { merge: true });
  return true;
}

function insertCalendarEvent(accessToken: string, eventBody: ReturnType<typeof getEventBody>) {
  return fetch(GOOGLE_EVENTS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(eventBody),
    cache: "no-store",
  });
}
