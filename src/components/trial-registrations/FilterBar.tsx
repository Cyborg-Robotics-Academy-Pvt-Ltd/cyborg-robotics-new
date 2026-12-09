"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  CalendarClock,
  CircleDot,
  Filter,
  MapPin,
  Search,
  Target,
  Thermometer,
  X,
  type LucideIcon,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar as CalendarPicker } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import {
  CenterFilter,
  LeadOutcomeFilter,
  LeadTempFilter,
  LocationFilter,
} from "@/app/enquire-form/types";
import {
  OFFLINE_CENTERS,
  LEAD_OUTCOME_OPTIONS,
  LEAD_TEMP_OPTIONS,
  STATUS_FILTER_OPTIONS,
} from "@/app/enquire-form/constants";
import {
  dateToYMD,
  formatYMDDisplay,
  ymdToDate,
} from "@/app/enquire-form/utils";

type Props = {
  locationFilter: LocationFilter;
  onLocationChange: (value: LocationFilter) => void;
  datePreset: string;
  onDatePresetChange: (value: string) => void;
  dateStart: string;
  onDateStartChange: (value: string) => void;
  dateEnd: string;
  onDateEndChange: (value: string) => void;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  statusFilter: string;
  onStatusChange: (value: string) => void;
  centerFilter: CenterFilter;
  onCenterChange: (value: CenterFilter) => void;
  leadTempFilter: LeadTempFilter;
  onLeadTempChange: (value: LeadTempFilter) => void;
  leadOutcomeFilter: LeadOutcomeFilter;
  onLeadOutcomeChange: (value: LeadOutcomeFilter) => void;
  trialDateFilter: string;
  onTrialDateChange: (value: string) => void;
  followUpDateFilter: string;
  onFollowUpDateChange: (value: string) => void;
  duplicatesOnly: boolean;
  onDuplicatesOnlyChange: (value: boolean) => void;
  onClearFilters: () => void;
};

const CONTROL =
  "h-9 rounded-lg border border-stone-200 bg-white text-sm shadow-sm transition-colors hover:border-stone-300 focus-visible:border-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/30";
const ACTIVE_CONTROL =
  "border-red-800 bg-red-800 text-white hover:border-red-800";
const ACTIVE_INPUT_CONTROL =
  "border-red-300 bg-red-50/60 text-red-800 hover:border-red-400";
const FILTER_OPTION_COUNT = 5;
const CHIP =
  "inline-flex max-w-full items-center gap-1.5 rounded-full border border-red-800 bg-red-800 py-1 pl-2.5 pr-1 text-xs text-white";

type FilterTriggerProps = {
  icon: LucideIcon;
  label: string;
  placeholder: string;
  active: boolean;
  className?: string;
};

function FilterTrigger({
  icon: Icon,
  label,
  placeholder,
  active,
  className,
}: FilterTriggerProps) {
  return (
    <SelectTrigger
      aria-label={label}
      className={cn(
        CONTROL,
        "w-full justify-start gap-2 px-3 [&>span]:flex-1 [&>span]:text-left",
        active && ACTIVE_CONTROL,
        className,
      )}
    >
      <Icon
        aria-hidden
        className={cn(
          "h-4 w-4 shrink-0",
          active ? "text-white" : "text-stone-400",
        )}
      />
      <SelectValue placeholder={placeholder} />
    </SelectTrigger>
  );
}

function DateFilter({
  label,
  value,
  onChange,
  icon: Icon,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  icon: LucideIcon;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={value ? `${label}: ${formatYMDDisplay(value)}` : label}
          className={cn(
            CONTROL,
            "inline-flex min-w-0 items-center gap-2 px-3 text-left",
            value ? ACTIVE_CONTROL : "text-stone-600",
          )}
        >
          <Icon
            aria-hidden
            className={cn(
              "h-4 w-4 shrink-0",
              value ? "text-red-600" : "text-stone-400",
            )}
          />
          <span className="truncate">
            {value ? formatYMDDisplay(value) : label}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto rounded-xl border-stone-200 bg-white p-0 shadow-lg"
        align="start"
      >
        <CalendarPicker
          mode="single"
          selected={ymdToDate(value)}
          onSelect={(date) => onChange(date ? dateToYMD(date) : "")}
          initialFocus
        />
        {value && (
          <div className="border-t border-stone-100 p-2">
            <button
              type="button"
              onClick={() => onChange("")}
              className="w-full rounded-md py-1.5 text-center text-xs font-medium text-stone-500 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
            >
              Clear date
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function FilterBar({
  locationFilter,
  onLocationChange,
  datePreset,
  onDatePresetChange,
  dateStart,
  onDateStartChange,
  dateEnd,
  onDateEndChange,
  searchTerm,
  onSearchChange,
  statusFilter,
  onStatusChange,
  centerFilter,
  onCenterChange,
  leadTempFilter,
  onLeadTempChange,
  leadOutcomeFilter,
  onLeadOutcomeChange,
  trialDateFilter,
  onTrialDateChange,
  followUpDateFilter,
  onFollowUpDateChange,
  duplicatesOnly,
  onDuplicatesOnlyChange,
  onClearFilters,
}: Props) {
  const [searchDraft, setSearchDraft] = useState(searchTerm);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftStatusFilter, setDraftStatusFilter] = useState(statusFilter);
  const [draftLeadTempFilter, setDraftLeadTempFilter] = useState(leadTempFilter);
  const [draftLeadOutcomeFilter, setDraftLeadOutcomeFilter] = useState(leadOutcomeFilter);
  const [draftTrialDateFilter, setDraftTrialDateFilter] = useState(trialDateFilter);
  const [draftFollowUpDateFilter, setDraftFollowUpDateFilter] = useState(followUpDateFilter);

  const setFilterMenuOpen = (open: boolean) => {
    if (open) {
      setDraftStatusFilter(statusFilter);
      setDraftLeadTempFilter(leadTempFilter);
      setDraftLeadOutcomeFilter(leadOutcomeFilter);
      setDraftTrialDateFilter(trialDateFilter);
      setDraftFollowUpDateFilter(followUpDateFilter);
    }
    setFiltersOpen(open);
  };

  const applyAdditionalFilters = () => {
    onStatusChange(draftStatusFilter);
    onLeadTempChange(draftLeadTempFilter);
    onLeadOutcomeChange(draftLeadOutcomeFilter);
    onTrialDateChange(draftTrialDateFilter);
    onFollowUpDateChange(draftFollowUpDateFilter);
    setFiltersOpen(false);
  };

  useEffect(() => {
    setSearchDraft(searchTerm);
  }, [searchTerm]);

  useEffect(() => {
    if (searchDraft === searchTerm) return;
    const timer = window.setTimeout(() => onSearchChange(searchDraft), 300);
    return () => window.clearTimeout(timer);
  }, [searchDraft, searchTerm, onSearchChange]);

  const activeFilters = [
    ...(locationFilter !== "all"
      ? [{
          key: "location",
          label: locationFilter === "online" ? "Online" : "Offline",
          remove: () => onLocationChange("all"),
        }]
      : []),
    ...(searchTerm.trim()
      ? [{
          key: "search",
          label: `Search: ${searchTerm.trim()}`,
          remove: () => onSearchChange(""),
        }]
      : []),
    ...(datePreset !== "all"
      ? [{
          key: "date",
          label: datePreset === "custom" && (dateStart || dateEnd)
            ? `Date: ${dateStart || "…"} – ${dateEnd || "…"}`
            : `Date: ${datePreset === "7d" ? "Last 7 days" : datePreset === "30d" ? "Last 30 days" : datePreset === "month" ? "This month" : datePreset === "custom" ? "Custom range" : "Today"}`,
          remove: () => {
            onDatePresetChange("all");
            onDateStartChange("");
            onDateEndChange("");
          },
        }]
      : []),
    ...(centerFilter !== "all"
      ? [{
          key: "center",
          label: `Center: ${centerFilter === "unable-to-visit-hq"
            ? "Unable to visit HQ"
            : OFFLINE_CENTERS.find((center) => center.id === centerFilter)?.name ?? centerFilter}`,
          remove: () => onCenterChange("all"),
        }]
      : []),
    ...(statusFilter !== "all"
      ? [{
          key: "status",
          label: `Status: ${STATUS_FILTER_OPTIONS.find((option) => option.value === statusFilter)?.label ?? statusFilter}`,
          remove: () => onStatusChange("all"),
        }]
      : []),
    ...(leadTempFilter !== "all"
      ? [{
          key: "temp",
          label: `Temp: ${LEAD_TEMP_OPTIONS.find((option) => option.value === leadTempFilter)?.label ?? leadTempFilter}`,
          remove: () => onLeadTempChange("all"),
        }]
      : []),
    ...(leadOutcomeFilter !== "all"
      ? [{
          key: "outcome",
          label: `Outcome: ${LEAD_OUTCOME_OPTIONS.find((option) => option.value === leadOutcomeFilter)?.label ?? leadOutcomeFilter}`,
          remove: () => onLeadOutcomeChange("all"),
        }]
      : []),
    ...(trialDateFilter
      ? [{
          key: "trial-date",
          label: `Trial: ${formatYMDDisplay(trialDateFilter)}`,
          remove: () => onTrialDateChange(""),
        }]
      : []),
    ...(followUpDateFilter
      ? [{
          key: "follow-up-date",
          label: `Follow-up: ${formatYMDDisplay(followUpDateFilter)}`,
          remove: () => onFollowUpDateChange(""),
        }]
      : []),
    ...(duplicatesOnly
      ? [{
          key: "duplicates",
          label: "Duplicates only",
          remove: () => onDuplicatesOnlyChange(false),
        }]
      : []),
  ];

  const activeFilterCount = activeFilters.length;

  return (
    <div role="search" aria-label="Filter enquiries" className="space-y-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-stone-200/80 bg-white p-2">
        <div className="relative min-w-[180px] flex-1 basis-52">
          <Search
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2",
              searchTerm ? "text-red-600" : "text-stone-400",
            )}
          />
          <Input
            type="search"
            aria-label="Search enquiries"
            placeholder="Search name, email or phone"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            className={cn(
              CONTROL,
              "w-full pl-9",
              searchTerm && ACTIVE_INPUT_CONTROL,
            )}
          />
        </div>

        <Select value={datePreset} onValueChange={onDatePresetChange}>
          <FilterTrigger
            icon={Calendar}
            label="Date range"
            placeholder="Date range"
            active={datePreset !== "all"}
            className="w-full sm:w-40"
          />
          <SelectContent>
            <SelectItem value="all">All dates</SelectItem>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="7d">Last 7 days</SelectItem>
            <SelectItem value="30d">Last 30 days</SelectItem>
            <SelectItem value="month">This month</SelectItem>
            <SelectItem value="custom">Custom range</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={centerFilter}
          onValueChange={(value) => onCenterChange(value as CenterFilter)}
        >
          <FilterTrigger
            icon={MapPin}
            label="Filter by center"
            placeholder="All centers"
            active={centerFilter !== "all"}
            className="w-full sm:w-44"
          />
          <SelectContent>
            <SelectItem value="all">All centers</SelectItem>
            <SelectItem value="unable-to-visit-hq">Unable to visit HQ</SelectItem>
            {OFFLINE_CENTERS.map((center) => (
              <SelectItem key={center.id} value={center.id}>
                {center.name.replace(", Pune", "")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Popover open={filtersOpen} onOpenChange={setFilterMenuOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`More filters, ${FILTER_OPTION_COUNT} options`}
              className={cn(
                CONTROL,
                "inline-flex shrink-0 items-center gap-2 px-3 font-medium text-stone-700",
                activeFilterCount > 0 && ACTIVE_CONTROL,
              )}
            >
              <Filter aria-hidden className="h-4 w-4" />
              Filters
              <span className={cn("tabular-nums", activeFilterCount > 0 ? "text-white" : "text-stone-500")}>
                {FILTER_OPTION_COUNT}
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-[min(22rem,calc(100vw-2rem))] space-y-3 rounded-xl border-stone-200 bg-white p-4 shadow-xl"
          >
            <p className="text-sm font-semibold text-stone-900">
              More filters
            </p>
            <Select value={draftStatusFilter} onValueChange={setDraftStatusFilter}>
              <FilterTrigger
                icon={CircleDot}
                label="Filter by trial status"
                placeholder="All statuses"
                active={draftStatusFilter !== "all"}
              />
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {STATUS_FILTER_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={draftLeadTempFilter}
              onValueChange={(value) => setDraftLeadTempFilter(value as LeadTempFilter)}
            >
              <FilterTrigger
                icon={Thermometer}
                label="Filter by lead temperature"
                placeholder="All temps"
                active={draftLeadTempFilter !== "all"}
              />
              <SelectContent>
                <SelectItem value="all">All temps</SelectItem>
                {LEAD_TEMP_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={draftLeadOutcomeFilter}
              onValueChange={(value) => setDraftLeadOutcomeFilter(value as LeadOutcomeFilter)}
            >
              <FilterTrigger
                icon={Target}
                label="Filter by lead outcome"
                placeholder="All outcomes"
                active={draftLeadOutcomeFilter !== "all"}
              />
              <SelectContent>
                <SelectItem value="all">All outcomes</SelectItem>
                {LEAD_OUTCOME_OPTIONS.filter((option) =>
                  ["opened", "joined", "closed", "nurture"].includes(option.value),
                ).map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <DateFilter
                label="Trial slot date"
                value={draftTrialDateFilter}
                onChange={setDraftTrialDateFilter}
                icon={Calendar}
              />
              <DateFilter
                label="Follow-up date"
                value={draftFollowUpDateFilter}
                onChange={setDraftFollowUpDateFilter}
                icon={CalendarClock}
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-stone-100 pt-3">
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="inline-flex h-9 items-center rounded-md border border-stone-200 bg-white px-3 text-sm font-medium text-stone-600 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyAdditionalFilters}
                className="inline-flex h-9 items-center rounded-md bg-red-800 px-3 text-sm font-medium text-white hover:bg-red-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
              >
                Apply filters
              </button>
            </div>
          </PopoverContent>
        </Popover>

        {datePreset === "custom" && (
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Input
              aria-label="Start date"
              type="date"
              value={dateStart}
              onChange={(event) => onDateStartChange(event.target.value)}
              className={cn(CONTROL, "w-full px-2 sm:w-36")}
            />
            <span className="hidden text-xs text-stone-400 sm:inline">to</span>
            <Input
              aria-label="End date"
              type="date"
              value={dateEnd}
              onChange={(event) => onDateEndChange(event.target.value)}
              className={cn(CONTROL, "w-full px-2 sm:w-36")}
            />
          </div>
        )}
      </div>

      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
          {activeFilters.map((filter) => (
            <span key={filter.key} className={CHIP}>
              <span className="truncate">{filter.label}</span>
              <button
                type="button"
                onClick={filter.remove}
                aria-label={`Remove ${filter.label} filter`}
                className="rounded-full p-1 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
              >
                <X aria-hidden className="h-3 w-3" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={onClearFilters}
            className="rounded px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
