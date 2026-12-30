"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  ChevronDown,
  FileSpreadsheet,
  Inbox,
  History,
  Link2,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";

import { useTrialRegistrations } from "@/components/hooks/useTrialRegistrations";
import { useRegistrationFilters } from "@/components/hooks/useRegistrationFilters";

import { FilterBar } from "@/components/trial-registrations/FilterBar";
import { DesktopTable } from "@/components/trial-registrations/DesktopTable";
import { LocationTabs } from "@/components/trial-registrations/LocationTabs";
import { MobileList } from "@/components/trial-registrations/MobileList";
import { EditDialog } from "@/components/trial-registrations/EditDialog";
import { FollowUpDialog } from "@/components/trial-registrations/FollowUpDialog";
import { ActivityDialog } from "@/components/trial-registrations/ActivityDialog";
import { StudentTimelineDialog } from "@/components/trial-registrations/StudentTimelineDialog";
import { DeleteAlertDialog } from "@/components/trial-registrations/DeleteAlertDialog";
import { RescheduleDialog } from "@/components/trial-registrations/RescheduleDialog";
import { ManualEnquiryDialog } from "@/components/trial-registrations/ManualEnquiryDialog";
import { LocationFilter, TrialRegistration } from "./types";
import { useAuth } from "@/lib/auth-context";
import { SalesAnalytics } from "@/components/trial-registrations/SalesAnalytics";
import toast from "react-hot-toast";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { STATUS_OPTIONS } from "@/app/enquire-form/constants";
import { statusLabel } from "@/app/enquire-form/utils";
import { toWhatsAppPhone } from "@/lib/phone";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

const istYmd = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const shiftYmd = (ymd: string, days: number) => {
  const [year, month, day] = ymd.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
};

const ENQUIRIES_PER_PAGE_OPTIONS = [10, 25, 50, 100];
type EnquiryView = "enquiries" | "analytics";

function writeViewAndModeToUrl(view: EnquiryView, mode: LocationFilter, replace = false) {
  const url = new URL(window.location.href);
  url.searchParams.set("view", view);
  url.searchParams.set("mode", mode);
  window.history[replace ? "replaceState" : "pushState"]({}, "", url);
}

const Page = () => {
  const [datePreset, setDatePreset] = useState("all");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [activeView, setActiveView] = useState<EnquiryView>("enquiries");
  const [currentPage, setCurrentPage] = useState(1);
  const [enquiriesPerPage, setEnquiriesPerPage] = useState(10);
  const density = "comfortable" as const;
  const [urlStateReady, setUrlStateReady] = useState(false);
  const skipPaginationResetRef = React.useRef(false);
  const dateRange = useMemo(() => {
    const today = istYmd(new Date());
    if (datePreset === "today") return { start: today, end: today };
    if (datePreset === "7d" || datePreset === "30d") {
      return { start: shiftYmd(today, -(datePreset === "7d" ? 6 : 29)), end: today };
    }
    if (datePreset === "month") return { start: `${today.slice(0, 7)}-01`, end: today };
    if (datePreset === "custom") return { start: customStart, end: customEnd };
    return { start: "", end: "" };
  }, [datePreset, customStart, customEnd]);
  const { userRole } = useAuth();
  const canDelete = userRole === "admin" || userRole === "superAdmin";
  const canModify = userRole !== null;
  const trainerView = userRole === "trainer";
  const marketingView = userRole === "marketing";
  const canAddTrialSlot =
    userRole === "admin" ||
    userRole === "sales" ||
    marketingView;
  const {
    registrations,
    loading,
    error,
    totalCount,
    modeCounts,
    isPaged,
    hasNextPage,
    goToNextPage,
    refresh: refreshRegistrations,
    updateStatus,
    updateSalesSelectedCenter,
    rescheduleTrial,
    addTrialSlot,
    sendTrialMeetingEmail,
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
  } = useTrialRegistrations({
    page: currentPage,
    pageSize: enquiriesPerPage,
  }, {
    enabled: urlStateReady,
    requireFullFeed: true,
  });

  const {
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    locationFilter,
    setLocationFilter,
    centerFilter,
    setCenterFilter,
    leadTempFilter,
    setLeadTempFilter,
    leadOutcomeFilter,
    setLeadOutcomeFilter,
    trialDateFilter,
    setTrialDateFilter,
    followUpDateFilter,
    setFollowUpDateFilter,
    sortField,
    sortDir,
    toggleSort,
    filtered: matchingRegistrations,
    locationCounts,
    hasActiveFilters: hasRegistrationFilters,
    setSortField,
    setSortDir,
  } = useRegistrationFilters(registrations, dateRange);

  const [todayTrialsOpen, setTodayTrialsOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [drawerRemarkDrafts, setDrawerRemarkDrafts] = useState<Record<string, string>>({});
  const [openTodayTrialId, setOpenTodayTrialId] = useState<string | null>(null);
  const [todayTrialSearch, setTodayTrialSearch] = useState("");
  const [drawerTimeFilter, setDrawerTimeFilter] = useState("all");
  const [todayTrialTime, setTodayTrialTime] = useState("");
  const todayDate = istYmd(new Date());
  const [drawerDateKey, setDrawerDateKey] = useState("today");
  const drawerDateOptions = [
    { key: "yesterday", label: "Yesterday", date: shiftYmd(todayDate, -1) },
    { key: "today", label: "Today", date: todayDate },
    { key: "tomorrow", label: "Tomorrow", date: shiftYmd(todayDate, 1) },
  ];
  const selectedDrawerDate = drawerDateOptions.find((option) => option.key === drawerDateKey) ?? drawerDateOptions[1];
  const todayRemarkTimes = useMemo(() => {
    const times = registrations.flatMap((registration) => {
      const match = registration.remark?.match(
        /Requested trial schedule:\s*(\d{4}-\d{2}-\d{2})\s+at\s+(\d{1,2}:\d{2})/i,
      );
      if (!match || match[1] !== todayDate) return [];
      return [`${match[2].slice(0, 2).padStart(2, "0")}:${match[2].slice(3, 5)}`];
    });
    return [...new Set(times)].sort();
  }, [registrations, todayDate]);
  const todayTimeOptions = ["10:00", "18:00", ...todayRemarkTimes]
    .filter((time, index, times) => time !== "11:00" && times.indexOf(time) === index);
  const todayTrials = useMemo(
    () => registrations
      .filter((registration) =>
        registration.trialDate === todayDate &&
        typeof registration.trialTime === "string" &&
        registration.trialTime.length > 0 &&
        registration.status !== "cancelled",
      )
      .sort((first, second) => String(first.trialTime).localeCompare(String(second.trialTime))),
    [registrations, todayDate],
  );
  const drawerTrials = useMemo(
    () => registrations
      .filter((registration) =>
        registration.trialDate === selectedDrawerDate.date &&
        typeof registration.trialTime === "string" &&
        registration.trialTime.length > 0 &&
        registration.status !== "cancelled",
      )
      .sort((first, second) => String(first.trialTime).localeCompare(String(second.trialTime))),
    [registrations, selectedDrawerDate.date],
  );
  const bookedDrawerTrialCount = drawerTrials.filter((registration) => registration.status === "booked").length;
  const showDrawerTrialCount = drawerTrials.filter((registration) => registration.status === "show").length;
  const searchedTodayTrials = useMemo(() => {
    const term = todayTrialSearch.trim().toLowerCase();
    if (!term) return drawerTrials;
    return drawerTrials.filter((registration) =>
      [registration.studentName, registration.locationName, registration.location, registration.trialTime]
        .some((value) => value?.toLowerCase().includes(term)),
    );
  }, [drawerTrials, todayTrialSearch]);
  const drawerTimes = [...new Set(searchedTodayTrials.map((registration) => String(registration.trialTime)))];
  const filtered = useMemo(() => {
    if (!todayTrialTime || trialDateFilter !== todayDate) return matchingRegistrations;
    return matchingRegistrations.filter((registration) => {
      if (registration.trialTime === todayTrialTime) return true;
      const match = registration.remark?.match(
        /Requested trial schedule:\s*(\d{4}-\d{2}-\d{2})\s+at\s+(\d{1,2}:\d{2})/i,
      );
      if (!match || match[1] !== todayDate) return false;
      return `${match[2].slice(0, 2).padStart(2, "0")}:${match[2].slice(3, 5)}` === todayTrialTime;
    });
  }, [matchingRegistrations, todayDate, todayTrialTime, trialDateFilter]);
  const hasActiveFilters =
    hasRegistrationFilters || datePreset !== "all";

  useEffect(() => {
    const readUrlState = () => {
      const params = new URLSearchParams(window.location.search);
      const requestedView = params.get("view");
      const requestedMode = params.get("mode");
      const view: EnquiryView = requestedView === "analytics" ? "analytics" : "enquiries";
      const mode: LocationFilter = requestedMode === "online" || requestedMode === "offline"
        ? requestedMode
        : "all";
      const requestedDate = params.get("date");
      const nextDatePreset = ["today", "7d", "30d", "month", "custom"].includes(requestedDate || "")
        ? requestedDate!
        : "all";
      const requestedCenter = params.get("center") || "all";
      const nextCenter = [
        "all",
        "unable-to-visit-hq",
        "kalyani-nagar-pune",
        "kharadi-pune",
        "magarpatta-pune",
      ].includes(requestedCenter)
        ? requestedCenter as typeof centerFilter
        : "all";
      const requestedStatus = params.get("status") || "all";
      const nextStatus = ["all", "booked", "show", "no-show", "reschedule", "cancelled", "not-booked"]
        .includes(requestedStatus)
        ? requestedStatus
        : "all";
      const requestedTemp = params.get("temp") || "all";
      const nextTemp = ["all", "hot", "warm", "cold"].includes(requestedTemp)
        ? requestedTemp as typeof leadTempFilter
        : "all";
      const requestedOutcome = params.get("outcome") || "all";
      const nextOutcome = ["all", "opened", "closed", "nurture", "later", "joined"].includes(requestedOutcome)
        ? requestedOutcome as typeof leadOutcomeFilter
        : "all";
      const requestedSort = params.get("sort");
      const requestedSortDir = params.get("dir");
      const requestedSize = Number(params.get("size"));
      skipPaginationResetRef.current = true;
      setActiveView(view);
      setLocationFilter(mode);
      setSearchTerm(params.get("q") || "");
      setDatePreset(nextDatePreset);
      setCustomStart(params.get("start") || "");
      setCustomEnd(params.get("end") || "");
      setCenterFilter(nextCenter);
      setStatusFilter(nextStatus);
      setLeadTempFilter(nextTemp);
      setLeadOutcomeFilter(nextOutcome);
      setTrialDateFilter(params.get("trialDate") || "");
      setFollowUpDateFilter(params.get("followUpDate") || "");
      setCurrentPage(Math.max(1, Number(params.get("page")) || 1));
      setEnquiriesPerPage(ENQUIRIES_PER_PAGE_OPTIONS.includes(requestedSize) ? requestedSize : 10);
      setSortField(requestedSort === "studentName" || requestedSort === "trialDate" || requestedSort === "createdAt"
        ? requestedSort
        : "createdAt");
      setSortDir(requestedSortDir === "asc" ? "asc" : "desc");
      setUrlStateReady(true);
    };
    readUrlState();
    window.addEventListener("popstate", readUrlState);
    return () => window.removeEventListener("popstate", readUrlState);
  }, [
    setLocationFilter,
    setSearchTerm,
    setCenterFilter,
    setStatusFilter,
    setLeadTempFilter,
    setLeadOutcomeFilter,
    setTrialDateFilter,
    setFollowUpDateFilter,
    setSortField,
    setSortDir,
  ]);

  useEffect(() => {
    if (!urlStateReady) return;
    const url = new URL(window.location.href);
    const params = url.searchParams;
    const setOrDelete = (key: string, value: string, defaultValue = "") => {
      if (value && value !== defaultValue) params.set(key, value);
      else params.delete(key);
    };
    params.set("view", activeView);
    params.set("mode", locationFilter);
    setOrDelete("q", searchTerm.trim());
    setOrDelete("date", datePreset, "all");
    setOrDelete("start", customStart);
    setOrDelete("end", customEnd);
    setOrDelete("center", centerFilter, "all");
    setOrDelete("status", statusFilter, "all");
    setOrDelete("temp", leadTempFilter, "all");
    setOrDelete("outcome", leadOutcomeFilter, "all");
    setOrDelete("trialDate", trialDateFilter);
    setOrDelete("followUpDate", followUpDateFilter);
    setOrDelete("page", String(currentPage), "1");
    setOrDelete("size", String(enquiriesPerPage), "10");
    setOrDelete("sort", sortField, "createdAt");
    setOrDelete("dir", sortDir, "desc");
    window.history.replaceState({}, "", url);
  }, [
    urlStateReady,
    activeView,
    locationFilter,
    searchTerm,
    datePreset,
    customStart,
    customEnd,
    centerFilter,
    statusFilter,
    leadTempFilter,
    leadOutcomeFilter,
    trialDateFilter,
    followUpDateFilter,
    currentPage,
    enquiriesPerPage,
    sortField,
    sortDir,
  ]);

  const changeView = (view: EnquiryView) => {
    setActiveView(view);
    writeViewAndModeToUrl(view, locationFilter);
  };
  const changeMode = (mode: LocationFilter) => {
    setLocationFilter(mode);
    writeViewAndModeToUrl(activeView, mode);
  };
  const handleViewKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next: EnquiryView = event.key === "Home"
      ? "enquiries"
      : event.key === "End"
        ? "analytics"
        : activeView === "enquiries"
          ? "analytics"
          : "enquiries";
    changeView(next);
    document.getElementById(`enquiry-view-${next}`)?.focus();
  };

  const bookingCounts = useMemo(
    () => filtered.reduce((counts, registration) => {
      if (!registration.trialDate || registration.status === "cancelled") return counts;
      if (registration.bookingOrigin === "direct") counts.direct++;
      if (registration.bookingOrigin === "follow-up") counts.followUp++;
      return counts;
    }, { direct: 0, followUp: 0 }),
    [filtered],
  );

  const exportEnquiries = async () => {
    if (filtered.length === 0 || exporting) return;
    setExporting(true);
    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Enquiries");
      worksheet.columns = [
        { header: "Registration ID", key: "id", width: 28 },
        { header: "Student Name", key: "studentName", width: 24 },
        { header: "Age", key: "age", width: 10 },
        { header: "Contact Number", key: "contactNumber", width: 18, style: { numFmt: "0" } },
        { header: "Email", key: "email", width: 30 },
        { header: "Program Interest", key: "programInterest", width: 24 },
        { header: "Referral Source", key: "referralSource", width: 20 },
        { header: "Location", key: "location", width: 24 },
        { header: "Trial Mode", key: "trialMode", width: 14 },
        { header: "Center", key: "center", width: 24 },
        { header: "Trial Date", key: "trialDate", width: 16 },
        { header: "Trial Time", key: "trialTime", width: 14 },
        { header: "Status", key: "status", width: 16 },
        { header: "Lead Temperature", key: "leadTemp", width: 18 },
        { header: "Lead Outcome", key: "leadOutcome", width: 16 },
        { header: "Next Follow Up", key: "nextFollowUpDate", width: 18 },
        { header: "Remark", key: "remark", width: 40 },
        { header: "Date Registered", key: "dateOfRegistration", width: 18 },
      ];
      filtered.forEach((registration) => worksheet.addRow({
        id: registration.id,
        studentName: registration.studentName,
        age: registration.age,
        contactNumber: registration.contactNumber ? Number(registration.contactNumber) : null,
        email: registration.email,
        programInterest: registration.programInterest,
        referralSource: registration.referralSource,
        location: registration.location,
        trialMode: registration.trialMode,
        center: registration.salesSelectedCenter || registration.locationName,
        trialDate: registration.trialDate,
        trialTime: registration.trialTime,
        status: registration.status,
        leadTemp: registration.leadTemp,
        leadOutcome: registration.leadOutcome,
        nextFollowUpDate: registration.nextFollowUpDate,
        remark: registration.remark,
        dateOfRegistration: registration.dateOfRegistration,
      }));
      worksheet.getRow(1).font = { bold: true };
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      saveAs(blob, `enquiries-${istYmd(new Date())}.xlsx`);
    } catch {
      toast.error("Unable to export enquiries. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const resultCount = isPaged ? totalCount : filtered.length;
  const totalPages = Math.max(1, Math.ceil(resultCount / enquiriesPerPage));

  const paginatedRegistrations = useMemo(() => {
    if (isPaged) return filtered;
    const start = (currentPage - 1) * enquiriesPerPage;
    return filtered.slice(start, start + enquiriesPerPage);
  }, [currentPage, enquiriesPerPage, filtered, isPaged]);

  useEffect(() => {
    if (skipPaginationResetRef.current) {
      skipPaginationResetRef.current = false;
      return;
    }
    setCurrentPage(1);
  }, [
    searchTerm,
    datePreset,
    customStart,
    customEnd,
    statusFilter,
    locationFilter,
    centerFilter,
    leadTempFilter,
    leadOutcomeFilter,
    trialDateFilter,
    followUpDateFilter,
    sortField,
    sortDir,
  ]);

  /* DIALOG TARGETS */

  const [activityOpen, setActivityOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<TrialRegistration | null>(null);
  const [followUpTarget, setFollowUpTarget] =
    useState<TrialRegistration | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TrialRegistration | null>(
    null,
  );
  const [rescheduleTarget, setRescheduleTarget] =
    useState<TrialRegistration | null>(null);
  const [openTimelineId, setOpenTimelineId] = useState<string | null>(null);
  const [detailsTarget, setDetailsTarget] = useState<TrialRegistration | null>(null);
  const [manualEnquiryOpen, setManualEnquiryOpen] = useState(false);
  const [meetingLinkTarget, setMeetingLinkTarget] = useState<TrialRegistration | null>(null);
  const [meetingLink, setMeetingLink] = useState("");

  const handleSendMeetingLink = async (id: string) => {
    const registration = registrations.find((item) => item.id === id);
    if (!registration) return false;
    if (userRole === "admin" || userRole === "sales") {
      setMeetingLinkTarget(registration);
      setMeetingLink("");
      return true;
    }
    return sendTrialMeetingEmail(id);
  };

  const shareMeetingLinkOnWhatsApp = async () => {
    if (!meetingLinkTarget || !meetingLink.trim()) return;
    let url: URL;
    try {
      url = new URL(meetingLink.trim());
    } catch {
      toast.error("Enter a valid meeting link.");
      return;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      toast.error("Enter a valid meeting link.");
      return;
    }
    const phone = toWhatsAppPhone(meetingLinkTarget.contactNumber);
    if (!phone) {
      toast.error("This enquiry does not have a valid contact number.");
      return;
    }
    try {
      await updateTrialMeetingLink(meetingLinkTarget.id, url.toString());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save the meeting link.");
      return;
    }
    const message = `Hi, here is the online trial session meeting link for ${meetingLinkTarget.studentName}: ${url.toString()}\n\nPlease join a few minutes before the session. We look forward to seeing you!\n\nCyborg Robotics Academy`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    setMeetingLinkTarget(null);
    setMeetingLink("");
  };

  const handleStatusChange = (id: string, status: string) => {
    if (!canModify) return;

    const registration = registrations.find((item) => item.id === id);
    if (!registration) return;

    if (
      status !== "reschedule" &&
      (!registration.trialDate || !registration.trialTime)
    ) {
      alert("Add a trial date and time before changing the trial status.");
      return;
    }

    if (status === "reschedule" && !trainerView) {
      setRescheduleTarget(registration);
      return;
    }

    updateStatus(id, status);
  };

  const saveTrialSlot = (
    id: string,
    date: string,
    time: string,
    trialMode?: "online" | "offline",
  ) => {
    const registration = registrations.find((item) => item.id === id);
    if (!registration) return Promise.resolve(false);

    return !registration.trialDate || !registration.trialTime
      ? addTrialSlot(id, date, time, trialMode)
      : rescheduleTrial(id, date, time);
  };

  const handleDelete = (registration: TrialRegistration) => {
    if (canDelete) setDeleteTarget(registration);
  };

  const applyNeedsSlotView = () => {
    setStatusFilter("not-booked");
    setCurrentPage(1);
  };

  const applyTodayView = () => {
    setTodayTrialTime("");
    setTrialDateFilter(todayDate);
    setCurrentPage(1);
  };

  const refreshPage = refreshRegistrations;

  /**
   * Whether the Counsellor Remark / Close Remark columns should
   * render at all. A table's columns are shared across every row,
   * so each only makes sense to show when at least one visible row
   * matches the relevant state.
   */
  const hasShowRows = useMemo(
    () => filtered.some((registration) => registration.status === "show"),
    [filtered],
  );

  const toolbarActions = (
    <>
      <button
        type="button"
        onClick={refreshPage}
        aria-label="Refresh enquiries"
        className="inline-flex h-9 items-center gap-2 rounded-md border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
      >
        <RefreshCw aria-hidden className="h-4 w-4" />
        Refresh
      </button>
      <button
        type="button"
        onClick={() => setActivityOpen(true)}
        className="inline-flex h-9 items-center gap-2 rounded-md border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
      >
        <History aria-hidden className="h-4 w-4" />
        Activity
      </button>
    </>
  );

  /* LOADING */

  if (loading && registrations.length === 0) {
    return (
      <div className="min-h-[400px] bg-stone-50 p-6" aria-busy="true" aria-label="Loading enquiries">
        <div className="mx-auto max-w-7xl space-y-4">
          <div className="h-9 w-56 animate-pulse rounded bg-stone-200" />
          <div className="h-12 animate-pulse rounded-xl bg-stone-200" />
          <div className="h-16 animate-pulse rounded-xl bg-stone-200" />
          <div className="space-y-2 rounded-xl border border-stone-200 bg-white p-4">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded bg-stone-100" />
            ))}
          </div>
          <span className="sr-only">Loading registrations…</span>
        </div>
      </div>
    );
  }

  /* ERROR */

  if (error && registrations.length === 0) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-3 bg-stone-50 px-4 text-center">
        <AlertTriangle aria-hidden className="h-7 w-7 text-red-600" />
        <p role="alert" className="max-w-xl text-sm text-stone-700">{error}</p>
        <button
          type="button"
          onClick={refreshPage}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 transition hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
        >
          <RefreshCw aria-hidden className="h-4 w-4" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50">
      <div className="mx-auto max-w-auto px-3 py-4 sm:px-5 lg:px-6">
        <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-900">
              Free Trial Enquiries
            </h1>
            <p className="mt-0.5 text-sm text-stone-500">
              Review and manage trial enquiries
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportEnquiries}
              disabled={exporting || filtered.length === 0}
              aria-label={exporting ? "Exporting enquiries to Excel" : `Export ${filtered.length} filtered enquiries to Excel`}
              title="Download the filtered enquiries as an Excel file"
              className="group inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-3.5 text-sm font-semibold text-red-800 shadow-sm transition duration-200 hover:border-red-300 hover:bg-red-50 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600/50 focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-400 disabled:shadow-none disabled:active:scale-100"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-100 text-red-800 transition-colors group-hover:bg-red-200 group-disabled:bg-stone-200 group-disabled:text-stone-400">
                <FileSpreadsheet aria-hidden className="h-4 w-4" />
              </span>
              <span>{exporting ? "Preparing file…" : "Export Excel"}</span>
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold tabular-nums text-red-800 group-disabled:bg-stone-200 group-disabled:text-stone-500">
                {filtered.length}
              </span>
            </button>
            {canAddTrialSlot && (
              <button
                type="button"
                onClick={() => setManualEnquiryOpen(true)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50 focus-visible:ring-offset-2"
              >
                <Plus aria-hidden className="h-4 w-4" />
                New enquiry
              </button>
            )}
          </div>
        </header>

        <div role="tablist" aria-label="Enquiry page views" className="mb-3 flex gap-5 border-b border-stone-200">
          {([
            { view: "enquiries", label: "Enquiries", Icon: Inbox },
            { view: "analytics", label: "Analytics", Icon: BarChart3 },
          ] as const).map(({ view, label, Icon }) => (
            <button
              key={view}
              id={`enquiry-view-${view}`}
              type="button"
              role="tab"
              aria-selected={activeView === view}
              tabIndex={activeView === view ? 0 : -1}
              onClick={() => changeView(view)}
              onKeyDown={handleViewKeyDown}
              className={`relative inline-flex items-center gap-2 pb-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 ${activeView === view ? "text-red-700" : "text-foreground/70 hover:text-foreground"}`}
            >
              <Icon aria-hidden className="h-4 w-4" />
              {label}
              {activeView === view && <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-red-700" />}
            </button>
          ))}
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <LocationTabs
            locationFilter={locationFilter}
            onChange={changeMode}
            counts={isPaged ? modeCounts : locationCounts}
          />
        </div>

        <div className="mb-2 flex flex-wrap gap-2" aria-label="Saved enquiry views">
          <button
            type="button"
            onClick={applyNeedsSlotView}
            aria-pressed={statusFilter === "not-booked"}
            className={`inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${statusFilter === "not-booked" ? "border-red-800 bg-red-800 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"}`}
          >
            Needs Slot
          </button>
          <button
            type="button"
            onClick={applyTodayView}
            aria-pressed={trialDateFilter === todayDate}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${trialDateFilter === todayDate ? "border-red-800 bg-red-800 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"}`}
          >
            <CalendarClock aria-hidden className="h-3.5 w-3.5" />
            Today&apos;s Trials
            <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-red-800">{todayTrials.length}</span>
          </button>
        </div>
        {trialDateFilter === todayDate && (
          <div className="mb-3 flex flex-wrap items-center gap-2" aria-label="Filter today’s trials by time">
            <button
              type="button"
              onClick={() => { setTodayTrialTime(""); setCurrentPage(1); }}
              aria-pressed={!todayTrialTime}
              className={`inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${!todayTrialTime ? "border-red-800 bg-red-800 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"}`}
            >
              All times
            </button>
            {todayTimeOptions.map((time) => (
              <button
                key={time}
                type="button"
                onClick={() => { setTodayTrialTime(time); setCurrentPage(1); }}
                aria-pressed={todayTrialTime === time}
                className={`inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${todayTrialTime === time ? "border-red-800 bg-red-800 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"}`}
              >
                {new Date(`2000-01-01T${time}:00`).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => setTodayTrialsOpen(true)}
          aria-haspopup="dialog"
          aria-label={`Today's Trials, ${todayTrials.length}`}
          title="Today's Trials"
          className="fixed bottom-16 right-5 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-gradient-to-br from-red-700 to-red-900 text-white shadow-[0_8px_24px_-6px_rgba(127,17,20,0.65)] ring-1 ring-red-950/10 transition duration-200 hover:scale-105 hover:shadow-[0_12px_28px_-6px_rgba(127,17,20,0.75)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
        >
          <CalendarClock aria-hidden className="h-5 w-5 drop-shadow-sm" />
          <span className="absolute -right-2 -top-2 min-w-6 rounded-full border-2 border-white bg-white px-1.5 py-0.5 text-center text-xs font-bold tabular-nums text-red-800 shadow-md">{todayTrials.length}</span>
        </button>
        <Dialog open={todayTrialsOpen} onOpenChange={setTodayTrialsOpen}>
          <DialogContent
            className="fixed inset-y-0 right-0 left-auto top-0 h-full w-full max-w-md translate-x-0 translate-y-0 grid-cols-1 gap-0 overflow-hidden rounded-none border-0 border-transparent p-0 sm:max-w-md"
            overlayClassName="bg-black/40"
          >
            <div className="flex h-full min-h-0 min-w-0 flex-col bg-stone-50/70">
              <DialogHeader className="gap-0.5 border-b border-red-900/20 bg-gradient-to-br from-[#7f1114] via-[#a81b1e] to-[#c7352c] px-4 py-1.5 pr-14 text-white">
                <DialogTitle className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white/15 ring-1 ring-white/20">
                    <CalendarClock aria-hidden className="h-3 w-3" />
                  </span>
                  {selectedDrawerDate.key === "today" ? "Today’s Trials" : `${selectedDrawerDate.label}’s Trials`}
                  <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold tabular-nums text-white">{drawerTrials.length}</span>
                </DialogTitle>
                <DialogDescription className="pl-[30px] text-[10px] leading-3 text-white/80">
                  {new Date(`${selectedDrawerDate.date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-3 gap-2 border-b border-stone-200 bg-white px-4 py-3 sm:px-5" aria-label="Choose trial date">
                {drawerDateOptions.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => {
                      setDrawerDateKey(option.key);
                      setDrawerTimeFilter("all");
                    }}
                    aria-pressed={drawerDateKey === option.key}
                    className={`min-w-0 rounded-lg border px-2 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${drawerDateKey === option.key ? "border-red-800 bg-red-800 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-red-200 hover:text-red-800"}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <dl className="grid min-w-0 grid-cols-3 gap-2 border-b border-stone-200 bg-white px-4 py-3">
                {[
                  { label: "Total", value: drawerTrials.length },
                  { label: "Booked", value: bookedDrawerTrialCount },
                  { label: "Show", value: showDrawerTrialCount },
                ].map(({ label, value }) => (
                  <div key={label} className="min-w-0 rounded-xl bg-stone-50 px-3 py-2.5">
                    <dt className="text-[10px] font-semibold uppercase text-stone-500">{label}</dt>
                    <dd className="text-lg font-bold tabular-nums text-stone-900">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="border-b border-stone-200 bg-white px-4 py-2 sm:px-5">
                <label className="relative block min-w-0">
                  <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                  <input
                    type="search"
                    value={todayTrialSearch}
                    onChange={(event) => setTodayTrialSearch(event.target.value)}
                    placeholder="Search student or center"
                    aria-label="Search trials by student or center"
                    className="h-8 w-full min-w-0 rounded-lg border border-stone-200 bg-stone-50 pl-9 pr-3 text-xs text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-red-400 focus:bg-white focus:ring-2 focus:ring-red-100"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5 border-b border-stone-200 bg-white px-4 pb-2 sm:px-5" aria-label="Jump to trial time">
                {[
                  { value: "all", label: "All times" },
                  ...drawerTimes.map((time) => ({
                    value: time,
                    label: new Date(`2000-01-01T${time}:00`).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
                  })),
                ].map((option) => {
                  const targetId = option.value === "all"
                    ? "today-trials-timeline"
                    : `today-trial-time-${option.value.replace(":", "-")}`;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={drawerTimeFilter === option.value}
                      onClick={() => {
                        setDrawerTimeFilter(option.value);
                        const target = document.getElementById(targetId);
                        if (option.value === "all") {
                          document.getElementById("today-trials-timeline")?.scrollTo({ top: 0, behavior: "smooth" });
                        } else {
                          const timeline = document.getElementById("today-trials-timeline");
                          if (timeline && target) {
                            const targetTop = target.getBoundingClientRect().top - timeline.getBoundingClientRect().top + timeline.scrollTop;
                            timeline.scrollTo({ top: targetTop - 12, behavior: "smooth" });
                          }
                        }
                      }}
                      className={`inline-flex h-7 items-center rounded-full border px-2.5 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 disabled:cursor-not-allowed disabled:opacity-40 ${drawerTimeFilter === option.value ? "border-red-800 bg-red-800 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-red-200 hover:text-red-800"}`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              <div id="today-trials-timeline" className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-scroll [scrollbar-gutter:stable] p-3 sm:p-4">
                {searchedTodayTrials.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-stone-300 bg-white px-4 py-10 text-center">
                    <p className="text-sm font-medium text-stone-700">
                      {drawerTrials.length === 0
                        ? `No trials booked for ${selectedDrawerDate.label.toLowerCase()}`
                        : "No matching students"}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">
                      {drawerTrials.length === 0
                        ? "Booked students will appear here."
                        : "Try another name or center."}
                    </p>
                  </div>
                ) : (
                  <div className="relative min-w-0 space-y-4 pl-7 before:absolute before:bottom-2 before:left-[9px] before:top-2 before:w-px before:bg-gradient-to-b before:from-red-400 before:via-red-200 before:to-stone-200">
                    {[...new Set(searchedTodayTrials.map((registration) => registration.trialTime))].map((time) => {
                      const bookings = searchedTodayTrials.filter((registration) => registration.trialTime === time);
                      return (
                        <section id={`today-trial-time-${time.replace(":", "-")}`} key={time} className="relative min-w-0 scroll-mt-4" aria-label={`Trials at ${time}`}>
                          <h3 className="relative mb-2 flex items-center gap-2 text-xs font-bold text-stone-900">
                            <span aria-hidden className="absolute -left-[25px] top-0.5 h-3.5 w-3.5 rounded-full border-[3px] border-red-700 bg-white ring-2 ring-white" />
                            {new Date(`2000-01-01T${time}:00`).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                            <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-stone-600">{bookings.length} {bookings.length === 1 ? "student" : "students"}</span>
                          </h3>
                          <ul className="min-w-0 space-y-1.5">
                            {bookings.map((registration) => (
                              <li key={registration.id} className={`min-w-0 rounded-lg border bg-white p-2.5 transition-colors ${openTodayTrialId === registration.id ? "border-red-200 shadow-md shadow-red-900/5" : "border-stone-200 shadow-sm hover:border-stone-300"}`}>
                                <button
                                  type="button"
                                  aria-expanded={openTodayTrialId === registration.id}
                                  aria-controls={`today-trial-details-${registration.id}`}
                                  onClick={() => setOpenTodayTrialId((current) => current === registration.id ? null : registration.id)}
                                  className="flex w-full min-w-0 items-center justify-between gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                                >
                                  <span className="min-w-0">
                                    <span className="block truncate text-xs font-semibold text-stone-900">{registration.studentName || "Student"}</span>
                                    <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs">
                                      {Number.isFinite(registration.age) && registration.age > 0 && (
                                        <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-800 ring-1 ring-inset ring-red-100">
                                          Age {registration.age}
                                        </span>
                                      )}
                                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${registration.trialMode === "online" ? "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-100" : "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-100"}`}>
                                        {registration.trialMode === "online" ? "Online" : "Offline"}
                                      </span>
                                      {registration.trialMode !== "online" && (registration.locationName || registration.location) && (
                                        <span className="min-w-0 truncate text-stone-500">{registration.locationName || registration.location}</span>
                                      )}
                                    </span>
                                  </span>
                                  <span className="flex shrink-0 items-center gap-2">
                                    <span className="hidden rounded-full bg-stone-100 px-2 py-1 text-[10px] font-semibold capitalize text-stone-600 sm:inline">
                                      {statusLabel(registration.status)}
                                    </span>
                                    <ChevronDown aria-hidden className={`h-4 w-4 text-stone-500 transition-transform duration-200 ease-out ${openTodayTrialId === registration.id ? "rotate-180" : ""}`} />
                                  </span>
                                </button>
                                <div
                                  id={`today-trial-details-${registration.id}`}
                                  aria-hidden={openTodayTrialId !== registration.id}
                                  inert={openTodayTrialId !== registration.id}
                                  className={`grid overflow-hidden transition-[grid-template-rows,opacity,margin] duration-200 ease-in-out motion-reduce:transition-none ${openTodayTrialId === registration.id ? "mt-3 grid-rows-[1fr] opacity-100" : "mt-0 grid-rows-[0fr] opacity-0"}`}
                                >
                                  <div className="min-h-0 overflow-hidden">
                                    <div className="grid gap-3 border-t border-stone-100 pt-3">
                                      <label className="grid gap-1.5 text-xs font-medium text-stone-600">
                                        Status
                                        <Select
                                          value={registration.status || "__blank__"}
                                          onValueChange={(value) => {
                                            if (value === "reschedule" && !trainerView) {
                                              setTodayTrialsOpen(false);
                                              setRescheduleTarget(registration);
                                              return;
                                            }
                                            void updateStatus(registration.id, value === "__blank__" ? "" : value).then((saved) => {
                                              if (saved) toast.success("Trial status updated.");
                                            });
                                          }}
                                          disabled={!canModify}
                                        >
                                          <SelectTrigger className="h-9 w-full text-sm">
                                            <SelectValue placeholder="Select status" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            <SelectItem value="__blank__">Clear status</SelectItem>
                                            {STATUS_OPTIONS.map((option) => (
                                              <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                      </label>
                                      <label className="grid gap-1.5 text-xs font-medium text-stone-600">
                                        Counsellor Remark
                                        <textarea
                                          value={drawerRemarkDrafts[registration.id] ?? registration.counsellorRemark ?? ""}
                                          onChange={(event) => setDrawerRemarkDrafts((current) => ({
                                            ...current,
                                            [registration.id]: event.target.value,
                                          }))}
                                          disabled={!canModify}
                                          maxLength={1000}
                                          rows={2}
                                          placeholder="Add counsellor remark"
                                          className="w-full resize-y rounded-md border border-stone-200 bg-white px-2.5 py-2 text-sm font-normal text-stone-700 outline-none placeholder:text-stone-400 focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:bg-stone-50"
                                        />
                                      </label>
                                      {canModify && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const remark = drawerRemarkDrafts[registration.id] ?? registration.counsellorRemark ?? "";
                                            void updateCounsellorRemark(registration.id, remark).then((saved) => {
                                              if (saved) toast.success("Counsellor remark saved.");
                                            });
                                          }}
                                          className="justify-self-end rounded-md bg-red-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                                        >
                                          Save remark
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </li>
                            ))}
                          </ul>
                        </section>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>

        <div className="mb-3 min-w-0">
          <FilterBar
            locationFilter={locationFilter}
            onLocationChange={changeMode}
            datePreset={datePreset}
            onDatePresetChange={(value) => { setDatePreset(value); setCurrentPage(1); }}
            dateStart={customStart}
            onDateStartChange={(value) => { setCustomStart(value); setCurrentPage(1); }}
            dateEnd={customEnd}
            onDateEndChange={(value) => { setCustomEnd(value); setCurrentPage(1); }}
            searchTerm={searchTerm}
            onSearchChange={(value) => { setSearchTerm(value); setCurrentPage(1); }}
            statusFilter={statusFilter}
            onStatusChange={(value) => { setStatusFilter(value); setCurrentPage(1); }}
            centerFilter={centerFilter}
            onCenterChange={(value) => { setCenterFilter(value); setCurrentPage(1); }}
            leadTempFilter={leadTempFilter}
            onLeadTempChange={(value) => { setLeadTempFilter(value); setCurrentPage(1); }}
            leadOutcomeFilter={leadOutcomeFilter}
            onLeadOutcomeChange={(value) => { setLeadOutcomeFilter(value); setCurrentPage(1); }}
            trialDateFilter={trialDateFilter}
            onTrialDateChange={(value) => { setTrialDateFilter(value); setCurrentPage(1); }}
            followUpDateFilter={followUpDateFilter}
            onFollowUpDateChange={(value) => { setFollowUpDateFilter(value); setCurrentPage(1); }}
          />
        </div>

        {(activeView === "analytics" || filtered.length === 0) && (
          <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 bg-stone-100/70 p-2">
            {toolbarActions}
          </div>
        )}
        {activeView === "enquiries" && filtered.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 bg-stone-100/70 p-2 md:hidden">
            {toolbarActions}
          </div>
        )}


        {/* EMPTY */}

        {activeView === "analytics" ? (
          <div className="mt-4 w-full min-w-0">
            <SalesAnalytics registrations={filtered} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-stone-300 bg-white py-20 text-center">
            <Inbox className="h-7 w-7 text-stone-300" />

            <p className="text-sm text-stone-500">
              {registrations.length === 0
                ? "No free trial registrations yet."
                : "Nothing matches your search or filter."}
            </p>

          </div>
        ) : (
          <>
            <DesktopTable
              toolbarContent={toolbarActions}
              resultCount={resultCount}
              registrations={paginatedRegistrations}
              hasShowRows={hasShowRows}
              canModify={canModify}
              canEditType={userRole === "admin"}
              trainerView={trainerView}
              marketingView={marketingView}
              showContact={!trainerView && (canModify || marketingView)}
              canAddTrialSlot={canAddTrialSlot}
              density={density}
              openTimelineId={openTimelineId}
              onTimelineToggle={(id) =>
                setOpenTimelineId((current) => (current === id ? null : id))
              }
              onViewDetails={setDetailsTarget}
              sortField={sortField}
              sortDir={sortDir}
              onToggleSort={toggleSort}
              onStatusChange={handleStatusChange}
              onSalesSelectedCenterChange={updateSalesSelectedCenter}
              onLeadTempChange={updateLeadTemp}
              onLeadOutcomeChange={updateLeadOutcome}
              onTrialModeChange={updateTrialMode}
              onCounsellorRemarkSave={updateCounsellorRemark}
              onCloseRemarkSave={updateCloseRemark}
              onFollowUpClick={setFollowUpTarget}
              onAddTrialSlot={setRescheduleTarget}
              onSendTrialMeetingEmail={handleSendMeetingLink}
              onEdit={setEditTarget}
              onDelete={handleDelete}
              canDelete={canDelete}
            />

            <MobileList
              registrations={paginatedRegistrations}
              canModify={canModify}
              trainerView={trainerView}
              marketingView={marketingView}
              showContact={!trainerView && (canModify || marketingView)}
              canAddTrialSlot={canAddTrialSlot}
              density={density}
              openTimelineId={openTimelineId}
              onTimelineToggle={(id) =>
                setOpenTimelineId((current) => (current === id ? null : id))
              }
              onViewDetails={setDetailsTarget}
              onStatusChange={handleStatusChange}
              onSalesSelectedCenterChange={updateSalesSelectedCenter}
              onLeadTempChange={updateLeadTemp}
              onLeadOutcomeChange={updateLeadOutcome}
              onCounsellorRemarkSave={updateCounsellorRemark}
              onCloseRemarkSave={updateCloseRemark}
              onFollowUpClick={setFollowUpTarget}
              onAddTrialSlot={setRescheduleTarget}
              onSendTrialMeetingEmail={handleSendMeetingLink}
              onEdit={setEditTarget}
              onDelete={handleDelete}
              canDelete={canDelete}
            />

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <label htmlFor="enquiries-per-page" className="text-sm text-stone-500">
                  Entries per page
                </label>
                <select
                  id="enquiries-per-page"
                  value={enquiriesPerPage}
                  onChange={(event) => {
                    setEnquiriesPerPage(Number(event.target.value));
                    setCurrentPage(1);
                  }}
                  className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-700"
                >
                  {ENQUIRIES_PER_PAGE_OPTIONS.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-4">
                {(totalPages > 1 || (isPaged && hasNextPage) || currentPage > 1) && <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((page) => page - 1)}
                    disabled={currentPage === 1}
                    className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Previous
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (isPaged && !goToNextPage()) return;
                      setCurrentPage((page) => page + 1);
                    }}
                    disabled={isPaged ? !hasNextPage : currentPage === totalPages}
                    className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>}
              </div>
            </div>
          </>
        )}
      </div>

      <EditDialog
        target={canModify ? editTarget : null}
        onClose={() => setEditTarget(null)}
        onSave={editRegistration}
      />

      <StudentTimelineDialog
        registration={detailsTarget}
        open={detailsTarget !== null}
        onOpenChange={(open) => { if (!open) setDetailsTarget(null); }}
        onLeadTempChange={async (id, value) => {
          await updateLeadTemp(id, value);
        }}
        onLeadOutcomeChange={async (id, value) => {
          await updateLeadOutcome(id, value);
        }}
        onFollowUp={(registration) => setFollowUpTarget(registration)}
      />

      <FollowUpDialog
        target={canModify ? followUpTarget : null}
        onClose={() => setFollowUpTarget(null)}
        onSave={addFollowUp}
        onUpdate={updateFollowUp}
      />

      {activityOpen && (
        <ActivityDialog
          open={activityOpen}
          onOpenChange={setActivityOpen}
          registrations={registrations}
        />
      )}

      {canDelete && (
        <DeleteAlertDialog
          target={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={deleteRegistration}
        />
      )}

      <RescheduleDialog
        target={canModify ? rescheduleTarget : null}
        allowAllDayAddSlot={canAddTrialSlot}
        onClose={() => setRescheduleTarget(null)}
        onSave={saveTrialSlot}
      />

      <ManualEnquiryDialog
        open={manualEnquiryOpen}
        onOpenChange={setManualEnquiryOpen}
      />

      <Dialog open={meetingLinkTarget !== null} onOpenChange={(open) => { if (!open) setMeetingLinkTarget(null); }}>
        <DialogContent className="overflow-hidden border-0 p-0 shadow-2xl sm:max-w-md">
          <div className="bg-gradient-to-br from-[#7f1114] via-[#a81b1e] to-[#c7352c] px-6 py-5 text-white">
            <DialogHeader>
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                <MessageCircle aria-hidden className="h-5 w-5" />
              </div>
              <DialogTitle className="text-lg font-bold text-white">Send meeting link</DialogTitle>
              <DialogDescription className="text-sm text-white/80">
                Share the online trial details directly with the parent on WhatsApp.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="space-y-5 px-6 py-5">
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Sending to</p>
              <p className="mt-1 text-sm font-semibold text-stone-900">{meetingLinkTarget?.studentName}</p>
              <p className="mt-0.5 text-sm text-stone-600">{meetingLinkTarget?.contactNumber || "No contact number available"}</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="trial-meeting-link" className="text-sm font-semibold text-stone-800">Meeting link</Label>
              <div className="relative">
                <Link2 aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <Input
                  id="trial-meeting-link"
                  type="url"
                  value={meetingLink}
                  onChange={(event) => setMeetingLink(event.target.value)}
                  placeholder="Paste your meeting URL"
                  className="h-11 pl-9 focus-visible:ring-[#942D2E]/30"
                />
              </div>
              <p className="text-xs leading-relaxed text-stone-500">A message with this link will be prepared in WhatsApp for you to review and send.</p>
            </div>
          </div>

          <DialogFooter className="flex-col-reverse gap-2 border-t border-stone-100 bg-stone-50 px-6 py-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setMeetingLinkTarget(null)} className="w-full sm:w-auto">Cancel</Button>
            <Button type="button" onClick={shareMeetingLinkOnWhatsApp} disabled={!meetingLink.trim()} className="w-full bg-[#25D366] text-white hover:bg-[#1fb85a] focus-visible:ring-[#25D366]/40 sm:w-auto">
              <MessageCircle aria-hidden className="mr-2 h-4 w-4" />
              Send Link on WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Page;
