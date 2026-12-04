"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase";

interface ActivityNotice {
  id: string;
  actorName: string;
  message: string;
}

export function StudentActivityNotifications() {
  const { user } = useAuth();
  const [notice, setNotice] = useState<ActivityNotice | null>(null);

  useEffect(() => {
    if (!user) return;

    let isInitialSnapshot = true;
    let latestActivityId: string | null = null;
    const activityQuery = query(
      collection(db, "studentActivityLogs"),
      orderBy("createdAt", "desc"),
      limit(1),
    );

    return onSnapshot(
      activityQuery,
      (snapshot) => {
        const latestActivity = snapshot.docs[0];
        if (isInitialSnapshot) {
          isInitialSnapshot = false;
          latestActivityId = latestActivity?.id || null;
          return;
        }

        if (!latestActivity || latestActivity.id === latestActivityId) return;
        latestActivityId = latestActivity.id;

        const activity = latestActivity.data();
        if (
          activity.action !== "Class added" &&
          activity.action !== "Classes added"
        ) {
          return;
        }

        setNotice({
          id: latestActivity.id,
          actorName: activity.actorName || "Unknown user",
          message:
            activity.notificationMessage ||
            `Class added for ${activity.studentName || "a student"}`,
        });
      },
      (error) => {
        console.error("Failed to subscribe to student activity:", error);
      },
    );
  }, [user?.uid]);

  useEffect(() => {
    if (!notice) return;

    const timeout = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  if (!notice) return null;

  return (
    <div className="pointer-events-none fixed right-4 top-4 z-[10000] w-[calc(100%-2rem)] max-w-[420px]">
      <div
        key={notice.id}
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-xl"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9F0712]/10 text-[#9F0712]">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9F0712]">
            Class added
          </p>
          <p className="mt-1 text-xs text-gray-600">
            Added by{" "}
            <span className="font-bold text-gray-900">{notice.actorName}</span>
          </p>
          <p className="mt-1 text-sm font-medium leading-5 text-gray-800">
            {notice.message}
          </p>
        </div>
      </div>
    </div>
  );
}
