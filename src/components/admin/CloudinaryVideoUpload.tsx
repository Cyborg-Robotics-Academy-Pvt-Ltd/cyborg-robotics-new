"use client";

import { useRef, useState } from "react";
import { authReady } from "@/lib/firebase";
import type { FFmpeg, ProgressEvent } from "@ffmpeg/ffmpeg";

type CompletedUpload = { id: string; videoUrl: string; publicId: string };
type Props = {
  onUploaded?: (upload: CompletedUpload) => void;
  className?: string;
};
type Part = { ETag: string; PartNumber: number };

async function tokenOrThrow() {
  const auth = await authReady;
  const user = auth?.currentUser;
  if (!user) throw new Error("Sign in as an administrator to upload videos.");
  return user.getIdToken();
}

export default function CloudinaryVideoUpload({ onUploaded, className }: Props) {
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [stage, setStage] = useState("");
  const ffmpegRef = useRef<FFmpeg | null>(null);
  const ffmpegLoadRef = useRef<Promise<FFmpeg> | null>(null);

  async function compressVideo(file: File, crf = 26): Promise<File> {
    setStage("Loading video compressor...");
    if (!ffmpegLoadRef.current) {
      ffmpegLoadRef.current = (async () => {
        const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
          import("@ffmpeg/ffmpeg"),
          import("@ffmpeg/util"),
        ]);
        const ffmpeg = new FFmpeg();
        const coreBase = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd";
        await ffmpeg.load({
          coreURL: await toBlobURL(`${coreBase}/ffmpeg-core.js`, "text/javascript"),
          wasmURL: await toBlobURL(`${coreBase}/ffmpeg-core.wasm`, "application/wasm"),
        });
        ffmpegRef.current = ffmpeg;
        return ffmpeg;
      })();
    }

    const ffmpeg = await ffmpegLoadRef.current;
    const { fetchFile } = await import("@ffmpeg/util");
    const extension = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "mp4";
    const inputName = `input-${Date.now()}.${extension}`;
    const outputName = `compressed-${Date.now()}.mp4`;
    const onProgress = ({ progress: ratio }: ProgressEvent) => {
      if (Number.isFinite(ratio)) setProgress(Math.max(0, Math.min(100, Math.round(ratio * 100))));
    };
    ffmpeg.on("progress", onProgress);
    setStage("Compressing video in this browser...");
    setProgress(0);
    try {
      await ffmpeg.writeFile(inputName, await fetchFile(file));
      await ffmpeg.exec([
        "-i", inputName,
        "-vf", "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        "-c:v", "libx264", "-crf", String(crf), "-preset", "fast",
        "-c:a", "aac", "-b:a", "128k",
        "-movflags", "+faststart",
        outputName,
      ]);
      const data = await ffmpeg.readFile(outputName);
      const videoBytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
      const compressed = new File([videoBytes], `${file.name.replace(/\.[^.]+$/, "")}.mp4`, { type: "video/mp4" });
      return compressed;
    } finally {
      ffmpeg.off("progress", onProgress);
      await ffmpeg.deleteFile(inputName).catch(() => undefined);
      await ffmpeg.deleteFile(outputName).catch(() => undefined);
    }
  }

  async function upload(file: File) {
    setBusy(true);
    setProgress(0);
    setMessage("");
    setStage("");
    try {
      if (file.size > 1024 * 1024 * 1024) {
        throw new Error("Browser compression supports source videos up to 1 GiB.");
      }
      let compressedFile = await compressVideo(file, 26);
      if (compressedFile.size > 95_000_000) {
        setStage("Optimizing further to fit Cloudinary's 100 MB upload limit...");
        compressedFile = await compressVideo(file, 32);
      }
      if (compressedFile.size > 99_000_000) {
        throw new Error("The compressed video is still over 99 MB. Choose a shorter or smaller source video.");
      }

      const token = await tokenOrThrow();
      const api = async (body: Record<string, unknown>) => {
        const response = await fetch("/api/admin/cloudinary-video", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Upload request failed.");
        return data;
      };
      const signed = await api({ action: "sign" }) as { timestamp: number; folder: string; signature: string; apiKey: string; cloudName: string };
      setStage(`Uploading compressed video to Cloudinary (${formatBytes(compressedFile.size)}; original ${formatBytes(file.size)})...`);
      const formData = new FormData();
      formData.append("file", compressedFile);
      formData.append("api_key", signed.apiKey);
      formData.append("timestamp", String(signed.timestamp));
      formData.append("folder", signed.folder);
      formData.append("signature", signed.signature);

      const cloudinaryResult = await new Promise<{ secure_url: string; public_id: string; format?: string; bytes?: number; duration?: number; width?: number; height?: number }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `https://api.cloudinary.com/v1_1/${signed.cloudName}/video/upload`);
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) setProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        };
        xhr.onload = () => {
          const result = JSON.parse(xhr.responseText || "{}");
          if (xhr.status < 200 || xhr.status >= 300) return reject(new Error(result.error?.message || `Cloudinary upload failed (${xhr.status}).`));
          resolve(result);
        };
        xhr.onerror = () => reject(new Error("Network error while uploading to Cloudinary."));
        xhr.send(formData);
      });

      const completed = await api({
        action: "save",
        fileName: compressedFile.name,
        originalFileName: file.name,
        originalFileSize: file.size,
        secureUrl: cloudinaryResult.secure_url,
        publicId: cloudinaryResult.public_id,
        format: cloudinaryResult.format || "mp4",
        bytes: cloudinaryResult.bytes ?? compressedFile.size,
        duration: cloudinaryResult.duration,
        width: cloudinaryResult.width,
        height: cloudinaryResult.height,
      }) as CompletedUpload;
      setProgress(100);
      setMessage(`Compressed and uploaded to Cloudinary: ${compressedFile.name}`);
      onUploaded?.(completed);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Video upload failed.");
      if (ffmpegLoadRef.current && !ffmpegRef.current) ffmpegLoadRef.current = null;
    } finally {
      setBusy(false);
    }
  }

  function formatBytes(bytes: number) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return (
    <div className={className}>
      <label className="block space-y-2">
        <span className="font-medium">Compress and upload a video to Cloudinary</span>
        <input
          type="file"
          accept="video/mp4,video/quicktime,video/webm"
          disabled={busy}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void upload(file);
          }}
          className="block w-full rounded border p-2 disabled:opacity-60"
        />
      </label>
      {busy && <div className="mt-3" role="status">{stage} {stage.startsWith("Compressing") || stage.startsWith("Uploading") ? `${progress}%` : ""}<progress className="ml-2 align-middle" max={100} value={progress} /></div>}
      {message && <p className="mt-2" role="status">{message}</p>}
    </div>
  );
}
