import { createSign } from "node:crypto";

const HEADERS = [
  "Registration ID", "Student Name", "Age", "Contact Number", "Email",
  "Program Interest", "Referral Source", "Location", "Trial Mode",
  "Center", "Trial Date", "Trial Time", "Status", "Lead Temperature",
  "Lead Outcome", "Next Follow Up", "Date Of Registration", "Created At",
];

type Enquiry = Record<string, unknown>;

function configured() {
  return Boolean(
    process.env.GOOGLE_SHEETS_SPREADSHEET_ID &&
    process.env.GOOGLE_SHEETS_CLIENT_EMAIL &&
    process.env.GOOGLE_SHEETS_PRIVATE_KEY,
  );
}

function base64Url(value: string | Buffer) {
  return Buffer.from(value).toString("base64url");
}

async function getAccessToken() {
  const email = process.env.GOOGLE_SHEETS_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_SHEETS_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!email || !privateKey) throw new Error("Google Sheets credentials are incomplete.");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64Url(JSON.stringify({
    iss: email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }))}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  const assertion = `${unsigned}.${base64Url(signer.sign(privateKey))}`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Google token request failed (${response.status}).`);
  const data = await response.json() as { access_token?: unknown };
  if (typeof data.access_token !== "string") throw new Error("Google token response was invalid.");
  return data.access_token;
}

function cell(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    return (value.toDate() as Date).toISOString();
  }
  return "";
}

function row(id: string, enquiry: Enquiry) {
  return [
    id, enquiry.studentName, enquiry.age, enquiry.contactNumber ?? enquiry.phone,
    enquiry.email, enquiry.programInterest, enquiry.referralSource, enquiry.location,
    enquiry.trialMode, enquiry.salesSelectedCenter ?? enquiry.locationName,
    enquiry.trialDate, enquiry.trialTime, enquiry.status, enquiry.leadTemp,
    enquiry.leadOutcome, enquiry.nextFollowUpDate, enquiry.dateOfRegistration,
    enquiry.createdAt,
  ].map(cell);
}

export async function syncEnquiryToGoogleSheet(id: string, enquiry: Enquiry) {
  if (!configured()) return;
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
  const tab = process.env.GOOGLE_SHEETS_TAB_NAME?.trim() || "Enquiries";
  if (!spreadsheetId) return;
  const token = await getAccessToken();
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;
  const quotedTab = `'${tab.replace(/'/g, "''")}'`;
  const range = `${quotedTab}!A:R`;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const read = await fetch(`${base}/values/${encodeURIComponent(`${quotedTab}!A:A`)}?majorDimension=COLUMNS`, {
    headers, cache: "no-store",
  });
  if (!read.ok) throw new Error(`Google Sheet read failed (${read.status}).`);
  const valuesData = await read.json() as { values?: unknown[][] };
  const ids = valuesData.values?.[0] ?? [];
  let targetRange: string;
  let method: "PUT" | "POST";
  let url: string;
  let values: unknown[][];
  if (!ids.length) {
    const append = await fetch(`${base}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      method: "POST", headers, body: JSON.stringify({ values: [HEADERS, row(id, enquiry)] }), cache: "no-store",
    });
    if (!append.ok) throw new Error(`Google Sheet append failed (${append.status}).`);
    return;
  }
  const rowIndex = ids.findIndex((value) => value === id);
  if (rowIndex === -1) {
    method = "POST";
    url = `${base}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
    values = [row(id, enquiry)];
  } else {
    method = "PUT";
    targetRange = `${quotedTab}!A${rowIndex + 1}:R${rowIndex + 1}`;
    url = `${base}/values/${encodeURIComponent(targetRange)}?valueInputOption=RAW`;
    values = [row(id, enquiry)];
  }
  const response = await fetch(url, { method, headers, body: JSON.stringify({ values }), cache: "no-store" });
  if (!response.ok) throw new Error(`Google Sheet sync failed (${response.status}).`);
}
