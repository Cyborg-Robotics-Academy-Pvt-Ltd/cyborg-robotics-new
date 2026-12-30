import { useCallback, useEffect, useRef, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getCountFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
  type Query,
  type QueryDocumentSnapshot,
  type DocumentData,
} from "firebase/firestore";

import { authReady, db } from "@/lib/firebase";
import { readApiJson } from "@/lib/read-api-json";
import { getTrialModeFromLocation } from "@/app/enquire-form/utils";
import {
  EditDraft,
  FollowUpEntry,
  LeadOutcome,
  LeadTemp,
  RegistrationActivityEntry,
  TrialRegistration,
  TrialStatus,
} from "@/app/enquire-form/types";

const COLLECTION = "freeTrialRegistrations";
const LISTENER_IDLE_GRACE_MS = 30_000;

type RegistrationFeedState = {
  registrations: TrialRegistration[];
  loading: boolean;
  error: string;
};

const registrationFeedSubscribers = new Set<
  (state: RegistrationFeedState) => void
>();
let registrationFeedState: RegistrationFeedState = {
  registrations: [],
  loading: true,
  error: "",
};
let stopRegistrationFeed: (() => void) | null = null;
let registrationFeedStopTimer: number | null = null;
let registrationCountCache: {
  counts: { all: number; online: number; offline: number };
  cachedAt: number;
} | null = null;
let registrationCountRequest: Promise<{
  all: number;
  online: number;
  offline: number;
}> | null = null;
const REGISTRATION_COUNT_CACHE_TTL_MS = 15_000;

function getRegistrationCounts() {
  const now = Date.now();
  if (
    registrationCountCache &&
    now - registrationCountCache.cachedAt < REGISTRATION_COUNT_CACHE_TTL_MS
  ) {
    return Promise.resolve(registrationCountCache.counts);
  }
  if (registrationCountRequest) return registrationCountRequest;

  registrationCountRequest = Promise.all([
    getCountFromServer(
      query(collection(db, COLLECTION), orderBy("createdAt", "desc")),
    ),
    getCountFromServer(
      query(collection(db, COLLECTION), where("trialMode", "==", "online")),
    ),
    getCountFromServer(
      query(collection(db, COLLECTION), where("trialMode", "==", "offline")),
    ),
  ])
    .then(([allSnapshot, onlineSnapshot, offlineSnapshot]) => {
      const counts = {
        all: allSnapshot.data().count,
        online: onlineSnapshot.data().count,
        offline: offlineSnapshot.data().count,
      };
      registrationCountCache = { counts, cachedAt: Date.now() };
      return counts;
    })
    .finally(() => {
      registrationCountRequest = null;
    });

  return registrationCountRequest;
}

function publishRegistrationFeed(state: RegistrationFeedState) {
  registrationFeedState = state;
  registrationFeedSubscribers.forEach((subscriber) => subscriber(state));
}

function startRegistrationFeed() {
  if (stopRegistrationFeed) return;

  const q = query(collection(db, COLLECTION), orderBy("createdAt", "desc"));
  stopRegistrationFeed = onSnapshot(
    q,
    (snapshot) => {
      publishRegistrationFeed({
        registrations: snapshot.docs.map(mapRegistration),
        loading: false,
        error: "",
      });
    },
    (err) => {
      console.error("Error fetching registrations:", err);
      publishRegistrationFeed({
        ...registrationFeedState,
        loading: false,
        error: "Failed to load registrations.",
      });
    },
  );
}

function subscribeToRegistrationFeed(
  subscriber: (state: RegistrationFeedState) => void,
) {
  if (registrationFeedStopTimer) {
    window.clearTimeout(registrationFeedStopTimer);
    registrationFeedStopTimer = null;
  }

  registrationFeedSubscribers.add(subscriber);
  subscriber(registrationFeedState);
  startRegistrationFeed();

  return () => {
    registrationFeedSubscribers.delete(subscriber);
    if (registrationFeedSubscribers.size || registrationFeedStopTimer) return;

    registrationFeedStopTimer = window.setTimeout(() => {
      registrationFeedStopTimer = null;
      if (registrationFeedSubscribers.size) return;
      stopRegistrationFeed?.();
      stopRegistrationFeed = null;
    }, LISTENER_IDLE_GRACE_MS);
  };
}

function stopIdleRegistrationFeed() {
  if (registrationFeedSubscribers.size) return;

  if (registrationFeedStopTimer) {
    window.clearTimeout(registrationFeedStopTimer);
    registrationFeedStopTimer = null;
  }

  stopRegistrationFeed?.();
  stopRegistrationFeed = null;
}

function refreshRegistrationFeed() {
  if (!stopRegistrationFeed) return;
  stopRegistrationFeed();
  stopRegistrationFeed = null;
  publishRegistrationFeed({ ...registrationFeedState, loading: true, error: "" });
  startRegistrationFeed();
}

async function getAuthToken(): Promise<string> {
  const auth = await authReady;
  const token = await auth?.currentUser?.getIdToken();
  if (!token) throw new Error("Please sign in before updating enquiries.");
  return token;
}

function getCreatedAtMillis(value: unknown): number {
  if (typeof value === "number") {
    return value > 0 && value < 1_000_000_000_000 ? value * 1000 : value;
  }

  if (value instanceof Date) return value.getTime();
  if (typeof value === "string") return Date.parse(value) || 0;

  if (value && typeof value === "object") {
    const timestamp = value as {
      toMillis?: () => number;
      toDate?: () => Date;
      seconds?: number;
      _seconds?: number;
    };

    if (typeof timestamp.toMillis === "function") return timestamp.toMillis();
    if (typeof timestamp.toDate === "function") return timestamp.toDate().getTime();
    if (typeof timestamp.seconds === "number") return timestamp.seconds * 1000;
    if (typeof timestamp._seconds === "number") return timestamp._seconds * 1000;
  }

  return 0;
}

/**
 * Pure mapper: Firestore doc -> TrialRegistration.
 * Explicit return type means a missing field fails the build here,
 * not somewhere downstream.
 */
function mapRegistration(
  docSnapshot: QueryDocumentSnapshot<DocumentData>,
): TrialRegistration {
  const data = docSnapshot.data();

  const location = typeof data.location === "string" ? data.location.trim() : "";
  const trialMode: TrialRegistration["trialMode"] =
    data.trialMode === "offline"
      ? "offline"
      : data.trialMode === "online"
        ? "online"
        : getTrialModeFromLocation(location).trialMode;

  const locationId = typeof data.locationId === "string" ? data.locationId : null;

  const locationName =
    typeof data.locationName === "string" ? data.locationName : "";

  const preferredCenter =
    typeof data.preferredCenter === "string" && data.preferredCenter.trim()
      ? data.preferredCenter.trim()
      : null;

  const salesSelectedCenter =
    typeof data.salesSelectedCenter === "string"
      ? data.salesSelectedCenter
      : null;

  const followUpHistory: FollowUpEntry[] = Array.isArray(data.followUpHistory)
    ? data.followUpHistory
    : [];
  const activityHistory: RegistrationActivityEntry[] = Array.isArray(data.activityHistory)
    ? data.activityHistory
    : [];

  return {
    id: docSnapshot.id,
    assignedTo: typeof data.assignedTo === "string" ? data.assignedTo : null,
    assignedToName: typeof data.assignedToName === "string" ? data.assignedToName : null,
    assignedToEmail: typeof data.assignedToEmail === "string" ? data.assignedToEmail : null,
    bookingOrigin:
      data.bookingOrigin === "direct" || data.bookingOrigin === "follow-up"
        ? data.bookingOrigin
        : data.createdFrom === "free-trial-page" && data.trialDate
          ? "direct"
          : undefined,
    studentName: data.studentName || "",
    age: typeof data.age === "number" ? data.age : Number(data.age || 0),
    contactNumber: data.contactNumber || "",
    email: data.email || "",
    programInterest:
      typeof data.programInterest === "string" ? data.programInterest : "",
    referralSource: data.referralSource || "",
    trialDate: typeof data.trialDate === "string" ? data.trialDate : "",
    trialTime: typeof data.trialTime === "string" ? data.trialTime : "",
    requestedTrialDate: typeof data.requestedTrialDate === "string" ? data.requestedTrialDate : "",
    requestedTrialTime: typeof data.requestedTrialTime === "string" ? data.requestedTrialTime : "",
    trialConfirmationEmailSentAt:
      getCreatedAtMillis(data.trialConfirmationEmailSentAt) || null,
    trialMeetingLink: typeof data.trialMeetingLink === "string" ? data.trialMeetingLink : "",
    location,
    trialMode,
    locationId,
    locationName,
    preferredCenter,
    salesSelectedCenter,
    // A submitted enquiry can exist before a trial slot is selected. Older
    // records may store that state as "incomplete" (or omit status entirely);
    // do not present those leads as booked.
    status:
      data.status === "show" ||
        data.status === "no-show" ||
        data.status === "reschedule" ||
        data.status === "cancelled"
        ? data.status
        : data.trialDate && data.trialTime
          ? "booked"
          : "",
    remark: typeof data.remark === "string" ? data.remark : "",
    counsellorRemark: typeof data.counsellorRemark === "string" ? data.counsellorRemark : "",
    leadTemp: (data.leadTemp as LeadTemp) || "",
    nextFollowUpDate: data.nextFollowUpDate || "",
    followUpHistory,
    activityHistory,
    leadOutcome: (data.leadOutcome as LeadOutcome) || "",
    closeRemark: data.closeRemark || "",
    dateOfRegistration: data.dateOfRegistration || "",
    // Pending server timestamps are null until the write is acknowledged.
    createdAt: getCreatedAtMillis(data.createdAt),
  };
}

/**
 * Owns the Firestore round-trip for trial registrations.
 *
 * The enquiry list uses a cursor-paged live query while browsing and expands
 * to the shared full live feed for global filters, search, and analytics.
 * Other consumers keep using the full feed by omitting pagination options.
 */
export function useTrialRegistrations(pagination?: {
  page: number;
  pageSize: number;
}, options?: { enabled?: boolean; requireFullFeed?: boolean }) {
  const page = pagination?.page ?? 1;
  const pageSize = pagination?.pageSize ?? 25;
  const [registrations, setRegistrations] = useState<TrialRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [totalCount, setTotalCount] = useState(0);
  const [modeCounts, setModeCounts] = useState({ all: 0, online: 0, offline: 0 });
  const [hasNextPage, setHasNextPage] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const enabled = options?.enabled ?? true;
  const [requireFullFeed, setRequireFullFeed] = useState(!pagination);
  const effectiveRequireFullFeed = options?.requireFullFeed ?? requireFullFeed;
  const pageCursors = useRef(new Map<number, QueryDocumentSnapshot<DocumentData>>());
  const currentPageLastDocument = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const pageCursorsPageSize = useRef(pageSize);
  const canUsePagedFeed =
    Boolean(pagination) &&
    !effectiveRequireFullFeed;

  useEffect(() => {
    if (pageCursorsPageSize.current === pageSize) return;
    pageCursors.current.clear();
    currentPageLastDocument.current = null;
    pageCursorsPageSize.current = pageSize;
  }, [pageSize]);

  /* REAL-TIME REGISTRATIONS */

  useEffect(() => {
    if (!enabled) return;
    if (canUsePagedFeed) {
      stopIdleRegistrationFeed();
      setLoading(true);
      setError("");
      // The previous full-feed result can be much larger than one page.
      // Clear it before switching the consumer into paged rendering so the
      // table never briefly mounts every registration during the transition.
      setRegistrations([]);

      let cancelled = false;
      let stop: (() => void) | null = null;
      let stopWarmFullFeed: (() => void) | null = null;
      let warmFullFeedTimer: number | null = null;
      let pageReady = false;
      const finishLoading = () => {
        if (pageReady) setLoading(false);
      };
      void getRegistrationCounts()
        .then((counts) => {
          if (cancelled) return;
          setTotalCount(counts.all);
          setModeCounts(counts);
        })
        .catch((err) => {
          if (cancelled) return;
          console.error("Error counting registrations:", err);
        });

      const listenToPage = async () => {
        let cursor = page === 1 ? null : pageCursors.current.get(page) || null;

        // Deep links can start on a later page without an in-memory cursor.
        // Walk only the preceding pages once to seed the cursor stack.
        if (page > 1 && !cursor) {
          let priorCursor: QueryDocumentSnapshot<DocumentData> | null = null;
          for (let priorPage = 1; priorPage < page; priorPage += 1) {
            const priorQuery: Query<DocumentData> = priorCursor
              ? query(collection(db, COLLECTION), orderBy("createdAt", "desc"), startAfter(priorCursor), limit(pageSize))
              : query(collection(db, COLLECTION), orderBy("createdAt", "desc"), limit(pageSize));
            const priorSnapshot = await getDocs(priorQuery);
            if (cancelled || priorSnapshot.empty) return;
            priorCursor = priorSnapshot.docs[priorSnapshot.docs.length - 1];
            pageCursors.current.set(priorPage + 1, priorCursor);
            if (priorSnapshot.size < pageSize) break;
          }
          cursor = pageCursors.current.get(page) || null;
        }

        if (cancelled) return;
        const pageQuery = cursor
          ? query(collection(db, COLLECTION), orderBy("createdAt", "desc"), startAfter(cursor), limit(pageSize))
          : query(collection(db, COLLECTION), orderBy("createdAt", "desc"), limit(pageSize));
        stop = onSnapshot(
          pageQuery,
          (snapshot) => {
            currentPageLastDocument.current = snapshot.docs[snapshot.docs.length - 1] || null;
            setHasNextPage(snapshot.docs.length === pageSize);
            if (currentPageLastDocument.current && snapshot.docs.length === pageSize) {
              pageCursors.current.set(page + 1, currentPageLastDocument.current);
            } else {
              pageCursors.current.delete(page + 1);
            }
            setRegistrations(snapshot.docs.map(mapRegistration));
            setTotalCount((current) => current || snapshot.size);
            pageReady = true;
            finishLoading();

            // Warm the shared full feed after the visible page is ready. The
            // table stays paged while this snapshot loads, and global filters
            // can reuse its live data instead of starting a second slow read.
            if (!stopWarmFullFeed && !warmFullFeedTimer) {
              warmFullFeedTimer = window.setTimeout(() => {
                warmFullFeedTimer = null;
                if (cancelled || stopWarmFullFeed) return;
                stopWarmFullFeed = subscribeToRegistrationFeed(() => { });
              }, 0);
            }
          },
          (err) => {
            console.error("Error fetching registrations page:", err);
            setError("Failed to load registrations.");
            setLoading(false);
          },
        );
      };

      // Deferring setup lets React's development Strict Mode cleanup cancel
      // the first replay before it opens a Firestore listener.
      const listenerStartTimer: number = window.setTimeout(() => {
        void listenToPage().catch((err) => {
          if (cancelled) return;
          console.error("Error preparing registrations page:", err);
          setError("Failed to load registrations.");
          setLoading(false);
        });
      }, 0);

      return () => {
        cancelled = true;
        window.clearTimeout(listenerStartTimer);
        if (warmFullFeedTimer) window.clearTimeout(warmFullFeedTimer);
        stopWarmFullFeed?.();
        stop?.();
      };
    }

    return subscribeToRegistrationFeed((state) => {
      setRegistrations(state.registrations);
      setLoading(state.loading);
      setError(state.error);
      setTotalCount(state.registrations.length);
      setModeCounts({
        all: state.registrations.length,
        online: state.registrations.filter((registration) => registration.trialMode === "online").length,
        offline: state.registrations.filter((registration) => registration.trialMode === "offline").length,
      });
      setHasNextPage(false);
    });
  }, [canUsePagedFeed, enabled, page, pageSize, refreshVersion]);

  const refresh = useCallback(() => {
    if (canUsePagedFeed) {
      setRefreshVersion((version) => version + 1);
    } else {
      refreshRegistrationFeed();
    }
  }, [canUsePagedFeed]);

  const goToNextPage = useCallback(() => {
    if (!currentPageLastDocument.current) return false;
    pageCursors.current.set(page + 1, currentPageLastDocument.current);
    return true;
  }, [page]);

  /* PATCH HELPER — server write; listener updates state */

  const patchRegistration = useCallback(
    async (id: string, payload: Record<string, unknown>) => {
      const token = await getAuthToken();
      const response = await fetch(
        `/api/enquire-form/registrations/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        },
      );
      const data = await readApiJson<{
        success?: boolean;
        message?: string;
      }>(response);

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update the enquiry.");
      }
    },
    [],
  );

  const patchRegistrationOptimistically = useCallback(
    async (
      id: string,
      field: "status" | "salesSelectedCenter" | "leadTemp" | "leadOutcome",
      value: string | null,
      payload: Record<string, unknown>,
    ) => {
      const registration = registrations.find((item) => item.id === id);
      if (!registration) {
        await patchRegistration(id, payload);
        return;
      }

      const previousValue = registration[field];
      setRegistrations((current) =>
        current.map((item) => item.id === id ? { ...item, [field]: value } : item),
      );

      try {
        await patchRegistration(id, payload);
      } catch (error) {
        setRegistrations((current) =>
          current.map((item) =>
            item.id === id && item[field] === value
              ? { ...item, [field]: previousValue }
              : item,
          ),
        );
        throw error;
      }
    },
    [patchRegistration, registrations],
  );

  /* STATUS */

  const updateStatus = useCallback(
    async (id: string, status: string) => {
      try {
        await patchRegistrationOptimistically(
          id,
          "status",
          status as TrialRegistration["status"],
          { status },
        );
        return true;
      } catch (err) {
        console.error("Error updating status:", err);
        const studentName = registrations.find((item) => item.id === id)?.studentName || "Unknown student";
        alert(`Failed to update status for ${studentName}. Please try again.`);
        return false;
      }
    },
    [patchRegistrationOptimistically, registrations],
  );

  const updateSalesSelectedCenter = useCallback(
    async (id: string, center: string | null) => {
      try {
        await patchRegistrationOptimistically(
          id,
          "salesSelectedCenter",
          center,
          { salesSelectedCenter: center },
        );
      } catch (err) {
        console.error("Error updating selected enquiry center:", err);
        const studentName = registrations.find((item) => item.id === id)?.studentName || "Unknown student";
        alert(`Failed to save the selected center for ${studentName}. Please try again.`);
      }
    },
    [patchRegistrationOptimistically, registrations],
  );

  const rescheduleTrial = useCallback(
    async (id: string, trialDate: string, trialTime: string) => {
      try {
        const token = await getAuthToken();
        const response = await fetch(`/api/free-trial/${id}/reschedule`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            trialDate,
            trialTime,
            bookingOrigin: "follow-up",
            action: "reschedule",
          }),
        });
        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to reschedule the trial.");
        }

        return true;
      } catch (err) {
        console.error("Error rescheduling trial:", err);
        alert(err instanceof Error ? err.message : "Unable to reschedule the trial.");
        return false;
      }
    },
    [],
  );

  const addTrialSlot = useCallback(
    async (
      id: string,
      trialDate: string,
      trialTime: string,
      trialMode?: "online" | "offline",
    ) => {
      try {
        const token = await getAuthToken();
        const response = await fetch(
          `/api/free-trial/${encodeURIComponent(id)}/reschedule`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              trialDate,
              trialTime,
              bookingOrigin: "follow-up",
              action: "add-slot",
              ...(trialMode ? { trialMode } : {}),
            }),
          },
        );
        const data = (await response.json()) as {
          success?: boolean;
          message?: string;
        };

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to add the trial slot.");
        }

        return true;
      } catch (err) {
        console.error("Error adding trial slot:", err);
        alert(err instanceof Error ? err.message : "Unable to add the trial slot.");
        return false;
      }
    },
    [],
  );

  const sendTrialMeetingEmail = useCallback(async (id: string) => {
    try {
      const token = await getAuthToken();
      const response = await fetch(
        `/api/enquire-form/registrations/${encodeURIComponent(id)}/trial-email`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const data = (await response.json()) as {
        success?: boolean;
        message?: string;
      };

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to send the trial email.");
      }

      alert("Trial meeting link email sent.");
      return true;
    } catch (err) {
      console.error("Error sending trial meeting link email:", err);
      alert(err instanceof Error ? err.message : "Unable to send the trial email.");
      return false;
    }
  }, []);

  /* REMARK (general — kept for parity; not currently wired to any column) */

  const updateRemark = useCallback(
    async (id: string, remark: string) => {
      try {
        await patchRegistration(id, { remark: remark.trim() });
      } catch (err) {
        console.error("Error updating remark:", err);
        alert("Failed to save remark. Please try again.");
      }
    },
    [patchRegistration],
  );

  /* COUNSELLOR REMARK */

  const updateCounsellorRemark = useCallback(
    async (id: string, counsellorRemark: string) => {
      try {
        await patchRegistration(id, {
          counsellorRemark: counsellorRemark.trim(),
        });
        return true;
      } catch (err) {
        console.error("Error updating counsellor remark:", err);
        alert("Failed to save counsellor remark. Please try again.");
        return false;
      }
    },
    [patchRegistration],
  );

  /* LEAD TEMP */

  const updateLeadTemp = useCallback(
    async (id: string, leadTemp: string) => {
      try {
        await patchRegistrationOptimistically(
          id,
          "leadTemp",
          leadTemp as TrialRegistration["leadTemp"],
          { leadTemp },
        );
      } catch (err) {
        console.error("Error updating lead temperature:", err);
        const studentName = registrations.find((item) => item.id === id)?.studentName || "Unknown student";
        alert(`Failed to update lead temperature for ${studentName}. Please try again.`);
      }
    },
    [patchRegistrationOptimistically, registrations],
  );

  /* LEAD OUTCOME */

  const updateLeadOutcome = useCallback(
    async (id: string, leadOutcome: string) => {
      try {
        await patchRegistrationOptimistically(
          id,
          "leadOutcome",
          leadOutcome as TrialRegistration["leadOutcome"],
          { leadOutcome },
        );
      } catch (err) {
        console.error("Error updating lead outcome:", err);
        const studentName = registrations.find((item) => item.id === id)?.studentName || "Unknown student";
        alert(`Failed to update lead outcome for ${studentName}. Please try again.`);
      }
    },
    [patchRegistrationOptimistically, registrations],
  );

  const updateTrialMode = useCallback(
    async (id: string, trialMode: TrialRegistration["trialMode"]) => {
      try {
        await patchRegistration(id, { trialMode });
        return true;
      } catch (err) {
        console.error("Error updating trial type:", err);
        alert("Failed to update trial type. Please try again.");
        return false;
      }
    },
    [patchRegistration],
  );

  const updateTrialMeetingLink = useCallback(
    async (id: string, trialMeetingLink: string) => {
      await patchRegistration(id, { trialMeetingLink });
    },
    [patchRegistration],
  );

  /* CLOSE REMARK */

  const updateCloseRemark = useCallback(
    async (id: string, closeRemark: string) => {
      try {
        await patchRegistration(id, { closeRemark: closeRemark.trim() });
      } catch (err) {
        console.error("Error updating close remark:", err);
        alert("Failed to save close remark. Please try again.");
      }
    },
    [patchRegistration],
  );

  /* FOLLOW UP */

  const addFollowUp = useCallback(
    async (
      registration: TrialRegistration,
      entry: FollowUpEntry,
    ): Promise<FollowUpEntry[] | null> => {
      try {
        const updatedHistory = [...(registration.followUpHistory || []), entry];

        await patchRegistration(registration.id, {
          nextFollowUpDate: entry.date,
          followUpHistory: updatedHistory,
        });

        return updatedHistory;
      } catch (err) {
        console.error("Error saving follow-up:", err);
        alert("Failed to save follow-up. Please try again.");
        return null;
      }
    },
    [patchRegistration],
  );

  const updateFollowUp = useCallback(
    async (
      registration: TrialRegistration,
      currentHistory: FollowUpEntry[],
      index: number,
      entry: FollowUpEntry,
    ): Promise<FollowUpEntry[] | null> => {
      try {
        const updatedHistory = [...currentHistory];
        if (index < 0 || index >= updatedHistory.length) {
          throw new Error("The follow-up entry no longer exists.");
        }

        updatedHistory[index] = entry;
        await patchRegistration(registration.id, {
          ...(index === updatedHistory.length - 1
            ? { nextFollowUpDate: entry.date }
            : {}),
          followUpHistory: updatedHistory,
        });

        return updatedHistory;
      } catch (err) {
        console.error("Error updating follow-up:", err);
        alert("Failed to update follow-up. Please try again.");
        return null;
      }
    },
    [patchRegistration],
  );

  /* EDIT */

  const editRegistration = useCallback(
    async (target: TrialRegistration, draft: EditDraft): Promise<boolean> => {
      const ageNum = Number(draft.age);

      if (draft.age !== "" && (!Number.isInteger(ageNum) || ageNum < 4 || ageNum > 18)) {
        alert("Age must be between 4 and 18.");
        return false;
      }

      const contactNumber = draft.contactNumber.trim();
      if (contactNumber && !/^\d{10}$/.test(contactNumber)) {
        alert("Contact number must be exactly 10 digits.");
        return false;
      }
      const email = draft.email.trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        alert("Enter a valid email address.");
        return false;
      }

      try {
        const location = draft.location.trim();

        await patchRegistration(target.id, {
          studentName: draft.studentName.trim(),
          age: draft.age === "" ? 0 : ageNum,
          contactNumber,
          email,
          trialDate: draft.trialDate.trim(),
          trialTime: draft.trialTime.trim(),
          location,
          programInterest: draft.programInterest.trim(),
          referralSource: draft.referralSource.trim(),
        });

        return true;
      } catch (err) {
        console.error("Error updating registration:", err);
        alert("Failed to save changes. Please try again.");
        return false;
      }
    },
    [patchRegistration],
  );

  /* DELETE */

  const deleteRegistration = useCallback(async (id: string): Promise<boolean> => {
    try {
      await deleteDoc(doc(db, COLLECTION, id));
      return true;
    } catch (err) {
      console.error("Error deleting registration:", err);
      alert("Failed to delete registration. Please try again.");
      return false;
    }
  }, []);

  return {
    registrations,
    loading,
    error,
    totalCount,
    modeCounts,
    isPaged: canUsePagedFeed,
    hasNextPage,
    goToNextPage,
    setRequireFullFeed,
    refresh,
    updateStatus,
    updateSalesSelectedCenter,
    rescheduleTrial,
    addTrialSlot,
    sendTrialMeetingEmail,
    updateRemark,
    updateCounsellorRemark,
    updateLeadTemp,
    updateLeadOutcome,
    updateTrialMode,
    updateTrialMeetingLink,
    updateCloseRemark,
    addFollowUp,
    updateFollowUp,
    editRegistration,
    deleteRegistration,
  };
}
