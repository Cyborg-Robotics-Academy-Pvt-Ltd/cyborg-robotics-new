import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";

async function requireAdmin(request: Request) {
  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) throw new Error("Unauthorized");
  const decoded = await adminAuth.verifyIdToken(token);
  const profile = await adminDb.collection("admins").doc(decoded.uid).get();
  if (!profile.exists || ["inactive", "pending"].includes(profile.data()?.status)) {
    throw new Error("Forbidden");
  }
  return decoded.uid;
}

function responseError(error: unknown) {
  const message = error instanceof Error ? error.message : "Request failed";
  const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 500;
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  try {
    const adminUid = await requireAdmin(request);
    const body = await request.json();
    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY || process.env.NEXT_PUBLIC_CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      throw new Error("Cloudinary video upload is not configured. Set cloud name, API key, and server-only API secret.");
    }

    if (body.action === "sign") {
      const timestamp = Math.floor(Date.now() / 1000);
      const folder = "videos";
      const signature = createHash("sha1")
        .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
        .digest("hex");
      return NextResponse.json({ timestamp, folder, signature, apiKey, cloudName });
    }

    if (body.action === "save") {
      const secureUrl = typeof body.secureUrl === "string" ? body.secureUrl : "";
      const publicId = typeof body.publicId === "string" ? body.publicId : "";
      const fileName = typeof body.fileName === "string" ? body.fileName.slice(0, 240) : "";
      const bytes = Number(body.bytes);
      let parsedUrl: URL | null = null;
      try { parsedUrl = new URL(secureUrl); } catch { /* validated below */ }
      if (
        !parsedUrl || parsedUrl.protocol !== "https:" || parsedUrl.hostname !== "res.cloudinary.com" ||
        !secureUrl.includes(`/${cloudName}/video/upload/`) || !publicId || !fileName ||
        !Number.isSafeInteger(bytes) || bytes < 1 || bytes > 100_000_000
      ) {
        return NextResponse.json({ error: "Invalid Cloudinary video metadata." }, { status: 400 });
      }

      const videoRef = await adminDb.collection("videos").add({
        videoUrl: secureUrl,
        secureUrl,
        publicId,
        resourceType: "video",
        fileName,
        originalFileName: typeof body.originalFileName === "string" ? body.originalFileName.slice(0, 240) : fileName,
        fileType: "video/mp4",
        fileSize: bytes,
        originalFileSize: Number.isSafeInteger(Number(body.originalFileSize)) ? Number(body.originalFileSize) : null,
        format: typeof body.format === "string" ? body.format : "mp4",
        duration: Number.isFinite(Number(body.duration)) ? Number(body.duration) : null,
        width: Number.isFinite(Number(body.width)) ? Number(body.width) : null,
        height: Number.isFinite(Number(body.height)) ? Number(body.height) : null,
        storage: "cloudinary",
        uploadedBy: adminUid,
        uploadedAt: FieldValue.serverTimestamp(),
      });
      return NextResponse.json({ id: videoRef.id, videoUrl: secureUrl, publicId });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    console.error("Cloudinary video upload request failed:", error);
    return responseError(error);
  }
}
