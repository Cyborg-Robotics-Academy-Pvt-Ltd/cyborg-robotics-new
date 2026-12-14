import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const actor = await adminAuth.verifyIdToken(token);
    const adminProfile = await adminDb.collection("admins").doc(actor.uid).get();
    if (
      !adminProfile.exists ||
      ["inactive", "pending"].includes(adminProfile.data()?.status)
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body: unknown = await request.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("userId" in body) ||
      typeof body.userId !== "string" ||
      !("password" in body) ||
      typeof body.password !== "string" ||
      body.password.length < 6 ||
      body.password.length > 128
    ) {
      return NextResponse.json({ error: "Invalid password update request." }, { status: 400 });
    }

    await adminAuth.updateUser(body.userId, { password: body.password });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to update the password." },
      { status: 500 },
    );
  }
}
