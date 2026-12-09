"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  Inbox,
  History,
  Plus,
  RefreshCw,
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
import { DeleteAlertDialog } from "@/components/trial-registrations/DeleteAlertDialog";
import { RescheduleDialog } from "@/components/trial-registrations/RescheduleDialog";
import { ManualEnquiryDialog } from "@/components/trial-registrations/ManualEnquiryDialog";
import { LocationFilter, TrialRegistration } from "./types";
import {
  EnquirySavedView,
  getEnquirySavedViewFilters,
} from "./enquiry-presets";
import { useAuth } from "@/lib/auth-context";
import { SalesAnalytics } from "@/components/trial-registrations/SalesAnalytics";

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
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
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
    setRequireFullFeed,
    updateStatus,
    updateSalesSelectedCenter,
    rescheduleTrial,
    addTrialSlot,
    sendTrialMeetingEmail,
    updateCounsellorRemark,
    updateLeadTemp,
    updateLeadOutcome,
    updateCloseRemark,
    addFollowUp,
    updateFollowUp,
    editRegistration,
    deleteRegistration,
  } = useTrialRegistrations({
    page: currentPage,
    pageSize: enquiriesPerPage,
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
    clearFilters,
    setSortField,
    setSortDir,
  } = useRegistrationFilters(registrations, dateRange);

  const filtered = useMemo(
    () => duplicatesOnly
      ? matchingRegistrations.filter((registration) => registration.isDuplicate)
      : matchingRegistrations,
    [duplicatesOnly, matchingRegistrations],
  );
  const hasActiveFilters =
    hasRegistrationFilters || datePreset !== "all" || duplicatesOnly;

  const requireFullRegistrationFeed =
    activeView === "analytics" ||
    hasActiveFilters ||
    locationFilter !== "all" ||
    sortField !== "createdAt" ||
    sortDir !== "desc";

  useEffect(() => {
    setRequireFullFeed(requireFullRegistrationFeed);
  }, [requireFullRegistrationFeed, setRequireFullFeed]);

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
      setDuplicatesOnly(params.get("duplicates") === "1");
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
    setOrDelete("duplicates", duplicatesOnly ? "1" : "");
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
    duplicatesOnly,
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
    duplicatesOnly,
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
  const [manualEnquiryOpen, setManualEnquiryOpen] = useState(false);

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

  const clearAllFilters = () => {
    clearFilters();
    setDatePreset("all");
    setCustomStart("");
    setCustomEnd("");
    setDuplicatesOnly(false);
  };

  const applySavedView = (view: EnquirySavedView) => {
    clearAllFilters();
    const savedViewFilters = getEnquirySavedViewFilters(view, istYmd(new Date()));
    setStatusFilter(savedViewFilters.statusFilter);
    setTrialDateFilter(savedViewFilters.trialDateFilter);
    setDuplicatesOnly(savedViewFilters.duplicatesOnly);
  };

  const refreshPage = () => window.location.reload();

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
      {activeView === "enquiries" && (
        <span className="mr-auto text-xs text-stone-500" aria-live="polite">
          Showing {resultCount ? (currentPage - 1) * enquiriesPerPage + 1 : 0}–
          {Math.min(currentPage * enquiriesPerPage, resultCount)} of {resultCount}
        </span>
      )}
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

  if (loading) {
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

  if (error) {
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
      <div className="mx-auto max-w-[1600px] px-3 py-4 sm:px-5 lg:px-6">
        <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-900">
              Free Trial Enquiries
            </h1>
            <p className="mt-0.5 text-sm text-stone-500">
              Review and manage trial enquiries
            </p>
          </div>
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
            onClick={() => applySavedView("needs-slot")}
            aria-pressed={statusFilter === "not-booked"}
            className={`inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${statusFilter === "not-booked" ? "border-red-800 bg-red-800 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"}`}
          >
            Needs Slot
          </button>
          <button
            type="button"
            onClick={() => applySavedView("today")}
            aria-pressed={trialDateFilter === istYmd(new Date())}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${trialDateFilter === istYmd(new Date()) ? "border-red-800 bg-red-800 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"}`}
          >
            <CalendarClock aria-hidden className="h-3.5 w-3.5" />
            Today&apos;s Trials
          </button>
          <button
            type="button"
            onClick={() => applySavedView("duplicates")}
            aria-pressed={duplicatesOnly}
            className={`inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${duplicatesOnly ? "border-red-800 bg-red-800 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"}`}
          >
            Duplicates
          </button>
        </div>

        <div className="mb-3 min-w-0">
          <FilterBar
            locationFilter={locationFilter}
            onLocationChange={changeMode}
            datePreset={datePreset}
            onDatePresetChange={setDatePreset}
            dateStart={customStart}
            onDateStartChange={setCustomStart}
            dateEnd={customEnd}
            onDateEndChange={setCustomEnd}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            statusFilter={statusFilter}
            onStatusChange={setStatusFilter}
            centerFilter={centerFilter}
            onCenterChange={setCenterFilter}
            leadTempFilter={leadTempFilter}
            onLeadTempChange={setLeadTempFilter}
            leadOutcomeFilter={leadOutcomeFilter}
            onLeadOutcomeChange={setLeadOutcomeFilter}
            trialDateFilter={trialDateFilter}
            onTrialDateChange={setTrialDateFilter}
            followUpDateFilter={followUpDateFilter}
            onFollowUpDateChange={setFollowUpDateFilter}
            duplicatesOnly={duplicatesOnly}
            onDuplicatesOnlyChange={setDuplicatesOnly}
            onClearFilters={clearAllFilters}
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

            {registrations.length > 0 && hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-sm font-medium text-red-600 hover:text-red-700"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <DesktopTable
              toolbarContent={toolbarActions}
              registrations={paginatedRegistrations}
              hasShowRows={hasShowRows}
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
              sortField={sortField}
              sortDir={sortDir}
              onToggleSort={toggleSort}
              onStatusChange={handleStatusChange}
              onSalesSelectedCenterChange={updateSalesSelectedCenter}
              onLeadTempChange={updateLeadTemp}
              onLeadOutcomeChange={updateLeadOutcome}
              onCounsellorRemarkSave={updateCounsellorRemark}
              onCloseRemarkSave={updateCloseRemark}
              onFollowUpClick={setFollowUpTarget}
              onAddTrialSlot={setRescheduleTarget}
              onSendTrialMeetingEmail={sendTrialMeetingEmail}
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
              onStatusChange={handleStatusChange}
              onSalesSelectedCenterChange={updateSalesSelectedCenter}
              onLeadTempChange={updateLeadTemp}
              onLeadOutcomeChange={updateLeadOutcome}
              onCounsellorRemarkSave={updateCounsellorRemark}
              onCloseRemarkSave={updateCloseRemark}
              onFollowUpClick={setFollowUpTarget}
              onAddTrialSlot={setRescheduleTarget}
              onSendTrialMeetingEmail={sendTrialMeetingEmail}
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
                <p className="text-sm text-stone-500">
                  Page {currentPage} of {totalPages} · {resultCount}{" "}
                  enquiries
                </p>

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

      <FollowUpDialog
        target={canModify ? followUpTarget : null}
        onClose={() => setFollowUpTarget(null)}
        onSave={addFollowUp}
        onUpdate={updateFollowUp}
      />

      <ActivityDialog
        open={activityOpen}
        onOpenChange={setActivityOpen}
        registrations={registrations}
      />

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
    </div>
  );
};

export default Page;
