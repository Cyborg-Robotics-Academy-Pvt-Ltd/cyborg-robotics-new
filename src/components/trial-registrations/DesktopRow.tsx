"use client";

import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  CalendarDays,
  Calendar,
  CalendarClock,
  CalendarPlus,
  Ban,
  Check,
  CheckCircle2,
  CircleDot,
  CircleX,
  Clock3,
  Flag,
  Globe,
  Globe2,
  History,
  Loader2,
  Mail,
  MapPin,
  MoreHorizontal,
  Pencil,
  Phone,
  Radio,
  Thermometer,
  Trash2,
  Users,
  X,
} from "lucide-react";

import { TableCell, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import {
  LEAD_OUTCOME_OPTIONS,
  LEAD_TEMP_OPTIONS,
  OFFLINE_CENTERS,
  STATUS_OPTIONS,
} from "@/app/enquire-form/constants";
import {
  formatTrialScheduleRemark,
  formatTrialTime,
  formatYMDDisplay,
  getDisplayLocation,
  getLocationType,
  initials,
  leadOutcomeStyle,
  leadTempStyle,
  normalizeLocation,
  statusStyle,
  statusLabel,
} from "@/app/enquire-form/utils";

import { TrialRegistration } from "@/app/enquire-form/types";
import { StudentTimelineStrip } from "./StudentTimelineStrip";

type Props = {
  registration: TrialRegistration;
  rowNumber: number;
  visibleColumnCount: number;
  hasShowRows: boolean;
  canModify: boolean;
  canEditType: boolean;
  trainerView: boolean;
  marketingView: boolean;
  showContact: boolean;
  canAddTrialSlot: boolean;
  openTimelineId: string | null;
  onTimelineToggle: (id: string) => void;
  onViewDetails: (registration: TrialRegistration) => void;
  canDelete: boolean;
  onStatusChange: (id: string, status: string) => void;
  onSalesSelectedCenterChange: (id: string, center: string | null) => void;
  onLeadTempChange: (id: string, value: string) => void;
  onLeadOutcomeChange: (id: string, value: string) => void;
  onTrialModeChange: (id: string, value: "online" | "offline") => Promise<boolean>;
  onCounsellorRemarkSave: (id: string, value: string) => void;
  onCloseRemarkSave: (id: string, value: string) => void;
  onFollowUpClick: (registration: TrialRegistration) => void;
  onAddTrialSlot: (registration: TrialRegistration) => void;
  onSendTrialMeetingEmail: (id: string) => Promise<boolean>;
  onEdit: (registration: TrialRegistration) => void;
  onDelete: (registration: TrialRegistration) => void;
};

/* -------------------------------------------------------------------------- */
/* Shared styles                                                              */
/* -------------------------------------------------------------------------- */

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-red-400/70 focus-visible:ring-offset-1";

/* Inline select: reads as a quiet pill, clearly interactive on hover/focus */
const selectTriggerBase = cn(
  "h-8 rounded-full border border-stone-200 bg-white px-2.5 text-xs font-medium shadow-none transition-colors",
  "hover:border-stone-300 hover:bg-stone-50 focus:ring-0 focus-visible:ring-2 focus-visible:ring-red-400/70",
  "disabled:cursor-default disabled:opacity-70 disabled:hover:border-stone-200 disabled:hover:bg-white",
);

/* Same colour as the header's sticky divider (stone-200) */
const STICKY_DIVIDER = "shadow-[1px_0_0_0_#e7e5e4]";
const STATUS_ICONS = {
  booked: CalendarClock,
  show: CheckCircle2,
  "no-show": CircleX,
  reschedule: Clock3,
  cancelled: Ban,
};
const OUTCOME_ICONS = {
  opened: CircleDot,
  closed: CircleX,
  joined: CheckCircle2,
  nurture: Thermometer,
  later: Clock3,
};

function ReferralSourceIcon({ source }: { source: string }) {
  const normalized = source.trim().toLocaleLowerCase();
  const imageSource = normalized.includes("instagram")
    ? "/assets/social-icons/instagram.webp"
    : normalized.includes("facebook") || normalized === "fb"
      ? "/assets/social-icons/Facebook.webp"
      : normalized.includes("whatsapp")
        ? "/assets/social-icons/whatsapp.png"
        : normalized.includes("linkedin")
          ? "/assets/social-icons/Linkedin.png"
          : normalized.includes("youtube")
            ? "/assets/social-icons/youtube.png"
            : normalized.includes("google")
              ? "/assets/social-icons/Google1.png"
              : null;

  if (imageSource) {
    return (
      <Image
        src={imageSource}
        alt=""
        width={24}
        height={24}
        className="mx-auto h-6 w-6 object-contain rounded-full"
        aria-hidden="true"
      />
    );
  }

  const Icon = /website|web|site/.test(normalized)
    ? Globe2
    : /friend|family|referral/.test(normalized)
      ? Users
      : /event|workshop/.test(normalized)
        ? CalendarDays
        : /walk.in|signboard/.test(normalized)
          ? MapPin
          : Radio;

  return <Icon aria-hidden className="mx-auto h-[18px] w-[18px] text-stone-500" />;
}

/* -------------------------------------------------------------------------- */
/* Follow-up urgency                                                          */
/* -------------------------------------------------------------------------- */

type FollowUpTone = "overdue" | "today" | "upcoming";

/** Accepts YYYY-MM-DD, DD/MM/YYYY and DD-MM-YYYY. Returns null if unparseable. */
function parseLocalDate(raw?: string | null): Date | null {
  if (!raw) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  const dmy = /^(\d{2})[/-](\d{2})[/-](\d{4})/.exec(raw);

  const parts = iso
    ? { y: +iso[1], m: +iso[2], d: +iso[3] }
    : dmy
      ? { y: +dmy[3], m: +dmy[2], d: +dmy[1] }
      : null;

  if (!parts) return null;

  const date = new Date(parts.y, parts.m - 1, parts.d);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getFollowUpTone(raw?: string | null): FollowUpTone | null {
  const date = parseLocalDate(raw);
  if (!date) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (date < today) return "overdue";
  if (date.getTime() === today.getTime()) return "today";
  return "upcoming";
}

const FOLLOW_UP_STYLES: Record<FollowUpTone | "none", string> = {
  overdue:
    "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200 hover:bg-red-100",
  today:
    "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200 hover:bg-amber-100",
  upcoming:
    "text-stone-600 ring-1 ring-inset ring-transparent hover:bg-stone-100 hover:text-red-600",
  none: "text-stone-500 ring-1 ring-inset ring-transparent hover:bg-stone-100 hover:text-red-600",
};

const FOLLOW_UP_LABEL: Record<FollowUpTone, string> = {
  overdue: "Overdue",
  today: "Due today",
  upcoming: "Upcoming",
};

/* -------------------------------------------------------------------------- */
/* Inline remark editor (replaces two duplicated editors)                     */
/* -------------------------------------------------------------------------- */

type InlineRemarkProps = {
  value: string;
  label: string;
  placeholder: string;
  emptyLabel: string;
  canEdit: boolean;
  onSave: (value: string) => void;
};

function InlineRemark({
  value,
  label,
  placeholder,
  emptyLabel,
  canEdit,
  onSave,
}: InlineRemarkProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  // Return focus to the trigger after closing the editor (keyboard users).
  useEffect(() => {
    if (wasEditing.current && !editing) triggerRef.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  const open = () => {
    setDraft(value); // always start from the latest server value
    setEditing(true);
  };

  const cancel = () => setEditing(false);

  const commit = () => {
    const next = draft.trim();
    if (next !== value.trim()) onSave(next);
    setEditing(false);
  };

  if (!canEdit) {
    return (
      <span
        title={value || undefined}
        className={cn(
          "block max-w-[220px] truncate px-1.5 py-1 text-sm",
          value ? "text-stone-700" : "text-stone-400",
        )}
      >
        {value || emptyLabel}
      </span>
    );
  }

  if (editing) {
    return (
      <div className="flex items-center gap-1">
        <Input
          autoFocus
          value={draft}
          maxLength={500}
          aria-label={label}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit();
            }
            if (event.key === "Escape") {
              event.stopPropagation();
              cancel();
            }
          }}
          className="h-8 rounded-lg border-red-300 bg-white text-sm shadow-sm focus-visible:ring-2 focus-visible:ring-red-400/40"
        />

        <button
          type="button"
          onClick={commit}
          aria-label="Save remark"
          title="Save (Enter)"
          className={cn(
            "rounded-md p-1.5 text-emerald-600 transition-colors hover:bg-emerald-50",
            focusRing,
          )}
        >
          <Check className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={cancel}
          aria-label="Cancel editing"
          title="Cancel (Esc)"
          className={cn(
            "rounded-md p-1.5 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-600",
            focusRing,
          )}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <button
      ref={triggerRef}
      type="button"
      onClick={open}
      title={value || undefined}
      aria-label={value ? `${label}: ${value}. Edit` : `${emptyLabel}`}
      className={cn(
        "group/remark flex max-w-[220px] items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-sm transition-colors",
        "hover:bg-stone-100 hover:text-red-600",
        value ? "text-stone-700" : "text-stone-400 italic",
        focusRing,
      )}
    >
      <span className="truncate">{value || emptyLabel}</span>
      <Pencil
        aria-hidden
        className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover/remark:opacity-100 group-focus-visible/remark:opacity-100"
      />
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Row                                                                        */
/* -------------------------------------------------------------------------- */

function DesktopRowImpl({
  registration,
  rowNumber,
  visibleColumnCount,
  hasShowRows,
  canModify,
  canEditType,
  trainerView,
  marketingView,
  showContact,
  canAddTrialSlot,
  openTimelineId,
  onTimelineToggle,
  onViewDetails,
  canDelete,
  onStatusChange,
  onSalesSelectedCenterChange,
  onLeadTempChange,
  onLeadOutcomeChange,
  onTrialModeChange,
  onCounsellorRemarkSave,
  onCloseRemarkSave,
  onFollowUpClick,
  onAddTrialSlot,
  onSendTrialMeetingEmail,
  onEdit,
  onDelete,
}: Props) {
  const { id } = registration;
  const timelineOpen = openTimelineId === id;

  const status = statusStyle(registration.status || "booked");
  const hasTrialSlot = Boolean(registration.trialDate && registration.trialTime);
  const sessionType = registration.trialMode === "offline" ? "Offline" : "Online";
  const bookedCenter = OFFLINE_CENTERS.find((center) => center.id === registration.locationId);
  const whatsappMessage = hasTrialSlot
    ? `Dear Parent,\n\nGreetings of the day!\n\nYour trial session at Cyborg Robotics Academy Pvt. Ltd. has been successfully booked and confirmed.\n\n*Booking Details:*\n\n- *Student Name:* ${registration.studentName}\n- *Age:* ${registration.age} Years\n- - *Date & Time:* ${formatYMDDisplay(registration.trialDate)} at ${formatTrialTime(registration.trialTime)}\n- *Session Type:* ${sessionType}\n\n*Center Location:* https://maps.app.goo.gl/e3w7MNEqsFQQXDLGA\n\nWe look forward to welcoming you!\n\nIf you need any assistance or have questions before your session, please feel free to call us at *9175159292*.\n\nWith Gratitude,\n*Sales Team*`
    : `Dear Parent,\n\nThank you for showing interest in CYBORG ROBOTICS ACADEMY PVT LTD!!!\n\nWe noticed that you have not booked the FREE trial session yet.\n\nWe would love to have ${registration.studentName} experience our hands-on robotics and coding classes!\n\nIf you have any questions about batches, age groups or schedules, please feel free to reply here or call us at 9175159292.\n\nWe’re happy to help you pick a convenient slot.\n\nWith Gratitude,\nSales Team!\nwww.cyborgrobotics.in`;
  const displayedStatus = hasTrialSlot ? registration.status || "" : "";
  const StatusIcon = STATUS_ICONS[registration.status as keyof typeof STATUS_ICONS] ?? CircleDot;
  const temp = leadTempStyle(registration.leadTemp);
  const outcome = leadOutcomeStyle(registration.leadOutcome);

  const locationType = getLocationType(registration);
  const displayLocation = getDisplayLocation(registration);

  const isShow = registration.status === "show";
  const isClosed = registration.leadOutcome === "closed";

  const followUpCount = registration.followUpHistory?.length ?? 0;

  // Closed leads no longer need chasing, so don't flag them.
  const followUpTone = isClosed
    ? null
    : getFollowUpTone(registration.nextFollowUpDate);

  const createdAt = registration.createdAt
    ? new Date(registration.createdAt)
    : null;
  const hasCreatedAt = createdAt !== null && !Number.isNaN(createdAt.getTime());

  const saveCounsellor = useCallback(
    (value: string) => onCounsellorRemarkSave(id, value),
    [id, onCounsellorRemarkSave],
  );
  const saveClose = useCallback(
    (value: string) => onCloseRemarkSave(id, value),
    [id, onCloseRemarkSave],
  );
  const [sendingTrialEmail, setSendingTrialEmail] = useState(false);

  const sendTrialEmail = async () => {
    setSendingTrialEmail(true);
    await onSendTrialMeetingEmail(id);
    setSendingTrialEmail(false);
  };

  const whatsappNumber = registration.contactNumber.replace(/\D/g, "");
  const whatsappPhone = whatsappNumber.length === 10 ? `91${whatsappNumber}` : whatsappNumber;
  const phoneHref = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(whatsappMessage)}`;

  const timelineColSpan = visibleColumnCount;
  const canEditTable = canModify && !trainerView;

  return (
    <>
      <TableRow className="group border-stone-100 transition-colors hover:bg-red-50/40 focus-within:bg-red-50/40">
        <TableCell className="sticky left-0 z-20 w-12 min-w-12 max-w-12 bg-white bg-clip-padding text-center text-xs tabular-nums text-stone-500 shadow-[1px_0_0_0_#e7e5e4] group-hover:bg-[#fffcf8] group-focus-within:bg-[#fffcf8]">
          {rowNumber}
        </TableCell>
        {/* STUDENT */}

        <TableCell
          data-column="student"
          className={cn(
            "sticky left-12 z-10 w-[260px] min-w-[260px] max-w-[260px] bg-white bg-clip-padding transition-colors group-hover:bg-[#fffcf8] group-focus-within:bg-[#fffcf8]",
            STICKY_DIVIDER,
          )}
        >
          {followUpTone === "overdue" && (
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 w-[3px] bg-red-500"
            />
          )}

          <div className="flex items-center gap-2">
            <div
              aria-hidden
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#A81B1E] text-[10px] font-semibold tracking-wide text-white"
            >
              {initials(registration.studentName)}
            </div>

            <div className="min-w-0">
              <p className="flex min-w-0 flex-nowrap items-center gap-x-1.5 overflow-hidden text-sm font-semibold text-stone-900">
                <span className="min-w-0 truncate" title={registration.studentName}>
                  {registration.studentName}
                </span>
                <span className="shrink-0 text-[11px] font-normal text-stone-500">
                  Age {registration.age}
                </span>
              </p>
              {hasCreatedAt && (
                <p className="mt-0.5 text-[10px] leading-4 text-stone-400 tabular-nums">
                  {createdAt.toLocaleDateString("en-IN", { dateStyle: "medium" })}
                  {" · "}
                  {createdAt.toLocaleTimeString("en-IN", { timeStyle: "short" })}
                </p>
              )}
              <button
                type="button"
                onClick={() => onTimelineToggle(id)}
                aria-expanded={timelineOpen}
                aria-label={`${timelineOpen ? "Hide" : "View"} ${registration.studentName}'s timeline`}
                className="mt-0.5 inline-flex items-center gap-1 self-start rounded text-[10px] font-medium text-stone-500 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
              >
                <History aria-hidden className="h-3 w-3" />
                {timelineOpen ? "Hide timeline" : "Timeline"}
              </button>
              <button type="button" onClick={() => onViewDetails(registration)} className="ml-2 mt-0.5 rounded text-[10px] font-medium text-red-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40">
                View details
              </button>
            </div>
          </div>
        </TableCell>

        {/* CONTACT */}

        {showContact && !trainerView && (
          <TableCell data-column="contact" className="w-[300px] min-w-[300px] max-w-[300px]">
            <div className="flex flex-col gap-1.5 text-sm">
              <a
                href={`mailto:${registration.email}`}
                title={registration.email}
                className={cn(
                  "flex min-w-0 items-start gap-1.5 rounded text-stone-600 transition-colors hover:text-red-600 hover:underline",
                  focusRing,
                )}
              >
                <Mail
                  aria-hidden
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400"
                />
                <span className="sr-only">Email </span>
                <span className="min-w-0 break-all">{registration.email}</span>
              </a>

              <a
                href={phoneHref}
                className={cn(
                  "flex items-center gap-1.5 rounded text-stone-600 tabular-nums transition-colors hover:text-red-600 hover:underline",
                  focusRing,
                )}
              >
                <Phone aria-hidden className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                <span className="sr-only">Message on WhatsApp </span>
                {registration.contactNumber}
              </a>
            </div>
          </TableCell>
        )}

        {/* PROGRAM OF INTEREST */}

        <TableCell data-column="program">
          {registration.programInterest ? (
            <span
              className="inline-flex whitespace-nowrap rounded-md bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700"
              title={registration.programInterest}
            >
              {registration.programInterest}
            </span>
          ) : (
            <span className="text-stone-400" title="Not provided">
              —
            </span>
          )}
        </TableCell>

        {/* MODE */}

        <TableCell data-column="mode">
          {canEditType ? (
            <Select
              value={registration.trialMode}
              onValueChange={(value) => {
                void onTrialModeChange(id, value as "online" | "offline");
              }}
            >
              <SelectTrigger aria-label={`Type for ${registration.studentName}`} className="h-8 w-28 rounded-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="online">Online</SelectItem>
                <SelectItem value="offline">Offline</SelectItem>
              </SelectContent>
            </Select>
          ) : (
          <div
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
              locationType === "online"
                ? "bg-blue-50 text-blue-700 ring-blue-200"
                : "bg-red-50 text-red-700 ring-red-200",
            )}
          >
            {locationType === "online" ? (
              <Globe aria-hidden className="h-3.5 w-3.5" />
            ) : (
              <MapPin aria-hidden className="h-3.5 w-3.5" />
            )}
            {locationType === "online" ? "Online" : "Offline"}
          </div>
          )}
        </TableCell>

        {/* TRIAL SLOT */}

        <TableCell data-column="trialSlot">
          {registration.trialDate && registration.trialTime ? (
            <div className="flex flex-col items-start gap-1.5">
              <div className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-100 bg-red-50 px-2 py-1 text-xs text-red-900">
                <Calendar aria-hidden className="h-3.5 w-3.5 text-red-600" />
                <span className="font-medium">
                  {formatYMDDisplay(registration.trialDate)}
                </span>
                <span className="text-red-700">
                  · {formatTrialTime(registration.trialTime)}
                </span>
              </div>
              {registration.trialMode === "online" && registration.trialMeetingLink && (
                <a
                  href={registration.trialMeetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50", focusRing)}
                >
                  Join online trial
                </a>
              )}
              {!trainerView &&
                canAddTrialSlot &&
                registration.trialMode === "online" &&
                (registration.status === "booked" ||
                  registration.status === "reschedule") && (
                  registration.trialConfirmationEmailSentAt ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <Check aria-hidden className="h-3.5 w-3.5" />
                      Meeting link sent
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void sendTrialEmail()}
                      disabled={sendingTrialEmail || (!registration.email && !canAddTrialSlot)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50",
                        focusRing,
                      )}
                    >
                      {sendingTrialEmail ? (
                        <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Mail aria-hidden className="h-3.5 w-3.5" />
                      )}
                      {sendingTrialEmail ? "Sending..." : "Send meeting link"}
                    </button>
                  )
                )}
            </div>
          ) : canAddTrialSlot && !trainerView ? (
            <button
              type="button"
              onClick={() => onAddTrialSlot(registration)}
              className={cn(
                "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-dashed border-red-300 px-2 py-1 text-xs font-medium text-red-700 transition-colors hover:border-red-400 hover:bg-red-50",
                focusRing,
              )}
            >
              <CalendarPlus aria-hidden className="h-3.5 w-3.5" />
              Add trial slot
            </button>
          ) : (
            <span className="text-stone-400">No trial slot</span>
          )}
        </TableCell>

        {/* ENQUIRY REMARK */}

        <TableCell data-column="enquiryRemark" className="min-w-[220px] max-w-[320px]">
          <p
            className={cn(
              "line-clamp-2 whitespace-normal text-sm",
              registration.remark ? "text-stone-700" : "text-stone-400",
            )}
            title={
              registration.remark
                ? formatTrialScheduleRemark(registration.remark)
                : undefined
            }
          >
            {registration.remark
              ? formatTrialScheduleRemark(registration.remark)
              : "—"}
          </p>
        </TableCell>

        {/* REFERRAL SOURCE */}

        <TableCell
          data-column="referralSource"
          className="!w-8 !min-w-8 !max-w-8 !px-1 text-center text-stone-700"
          title={registration.referralSource || "Not provided"}
          style={{ width: 32, minWidth: 32, maxWidth: 32 }}
        >
          {registration.referralSource ? (
            <span
              role="img"
              aria-label={registration.referralSource}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-stone-50 ring-1 ring-stone-200"
            >
              <ReferralSourceIcon source={registration.referralSource} />
            </span>
          ) : (
            <span aria-label="Not provided" className="text-stone-400">
              —
            </span>
          )}
        </TableCell>

        {/* LOCATION */}

        <TableCell data-column="location">
          <div className="flex items-center gap-2">
            <div
              aria-hidden
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                locationType === "online" ? "bg-blue-50" : "bg-red-50",
              )}
            >
              {locationType === "online" ? (
                <Globe className="h-4 w-4 text-blue-600" />
              ) : (
                <MapPin className="h-4 w-4 text-red-600" />
              )}
            </div>

            <div className="min-w-0">
              <p
                className="max-w-[180px] truncate font-medium text-stone-700"
                title={displayLocation}
              >
                {displayLocation}
              </p>

              {locationType === "offline" &&
                registration.location &&
                registration.locationName &&
                normalizeLocation(registration.location) !==
                normalizeLocation(registration.locationName) && (
                  <p
                    className="max-w-[180px] truncate text-xs text-stone-500"
                    title={registration.location}
                  >
                    {registration.location}
                  </p>
                )}
            </div>
            {marketingView && (
              <span
                className={cn(
                  "ml-2 inline-flex shrink-0 rounded-full px-2 py-1 text-[10px] font-medium ring-1 ring-inset",
                  locationType === "online"
                    ? "bg-blue-50 text-blue-700 ring-blue-200"
                    : "bg-red-50 text-red-700 ring-red-200",
                )}
              >
                {locationType === "online" ? "Online" : "Offline"}
              </span>
            )}
          </div>
        </TableCell>

        {/* VISIT OPTION */}

        <TableCell data-column="visitOption">
          {registration.preferredCenter ? (
            <div className="space-y-1.5">
              <p className={`whitespace-nowrap text-sm font-medium ${registration.preferredCenter === "unable-to-visit-hq" ? "text-red-700" : "text-stone-700"}`}>
                {registration.preferredCenter === "kalyani-nagar"
                  ? "Kalyani Nagar HQ trial"
                  : "Unable to visit HQ"}
              </p>
              <Select
                value={registration.salesSelectedCenter ?? "unselected"}
                onValueChange={(value) =>
                  onSalesSelectedCenterChange(
                    id,
                    value === "unselected" ? null : value,
                  )
                }
                disabled={!canEditTable}
              >
                <SelectTrigger
                  aria-label={`Center selected after sales call for ${registration.studentName}`}
                  className={cn(selectTriggerBase, "h-7 w-[170px] text-xs")}
                >
                  <SelectValue placeholder="Select center after call" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unselected">Select after call</SelectItem>
                  {OFFLINE_CENTERS.map((center) => (
                    <SelectItem key={center.id} value={center.id}>
                      {center.name}
                    </SelectItem>
                  ))}
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : (
            <span className="whitespace-nowrap text-sm text-stone-700">
              {registration.preferredCenter === "kalyani-nagar"
                ? "Kalyani Nagar HQ trial"
                : "—"}
            </span>
          )}
        </TableCell>

        {/* TRIAL STATUS */}

        <TableCell data-column="trialStatus">
          <Select
            value={displayedStatus || "__blank__"}
            onValueChange={(value) => onStatusChange(id, value === "__blank__" ? "" : value)}
            disabled={!canEditTable}
          >
            <SelectTrigger
              aria-label={`Trial status for ${registration.studentName}`}
              className={cn(selectTriggerBase, "w-[145px]", hasTrialSlot ? status.text : "text-stone-400")}
            >
              <div className="flex items-center gap-1.5">
                {hasTrialSlot && <StatusIcon aria-hidden className="h-3.5 w-3.5 shrink-0" />}
                <SelectValue>
                  {displayedStatus ? statusLabel(displayedStatus) : "Not booked"}
                </SelectValue>
              </div>
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="__blank__">
                <span className="flex items-center gap-2">
                  <X aria-hidden className="h-3.5 w-3.5 text-stone-400" />
                  Clear status
                </span>
              </SelectItem>
              {STATUS_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  <span className="flex items-center gap-2">
                    {(() => {
                      const OptionIcon = STATUS_ICONS[option.value as keyof typeof STATUS_ICONS] ?? CircleDot;
                      return <OptionIcon aria-hidden className={cn("h-3.5 w-3.5", statusStyle(option.value).text)} />;
                    })()}
                    {option.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </TableCell>

        {/* COUNSELLOR REMARK — column only when at least one visible row
          is "show"; cell content only when THIS row is "show" */}

        {hasShowRows && (
          <TableCell data-column="counsellorRemark" className="min-w-[200px]">
            {isShow ? (
              <InlineRemark
                value={registration.counsellorRemark || ""}
                label="Counsellor remark"
                placeholder="Add counsellor remark…"
                emptyLabel="Add counsellor remark"
                canEdit={canEditTable}
                onSave={saveCounsellor}
              />
            ) : (
              <span aria-hidden className="px-1.5 text-stone-300">
                —
              </span>
            )}
          </TableCell>
        )}

        {/* LEAD TEMP */}

        <TableCell data-column="leadTemp">
          <Select
            value={registration.leadTemp ?? ""}
            onValueChange={(value) => onLeadTempChange(id, value)}
            disabled={!canEditTable}
          >
            <SelectTrigger
              aria-label={`Lead temperature for ${registration.studentName}`}
              className={cn(selectTriggerBase, "w-[120px]", temp.text)}
            >
              <div className="flex items-center gap-1.5">
                <Thermometer aria-hidden className="h-3.5 w-3.5" />
                <SelectValue placeholder="Lead temp" />
              </div>
            </SelectTrigger>

            <SelectContent>
              {LEAD_TEMP_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </TableCell>

        {/* NEXT FOLLOW-UP */}

        <TableCell data-column="nextFollowUp">
          <button
            type="button"
            onClick={() => onFollowUpClick(registration)}
            disabled={!canEditTable}
            title={
              followUpTone
                ? `${FOLLOW_UP_LABEL[followUpTone]} — ${formatYMDDisplay(registration.nextFollowUpDate)}`
                : undefined
            }
            className={cn(
              "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-sm font-medium transition-colors",
              FOLLOW_UP_STYLES[followUpTone ?? "none"],
              !canEditTable && "cursor-default opacity-80 hover:bg-transparent",
              focusRing,
            )}
          >
            <CalendarClock
              aria-hidden
              className={cn(
                "h-3.5 w-3.5 shrink-0",
                followUpTone === "overdue" || followUpTone === "today"
                  ? "text-current"
                  : "text-stone-400",
              )}
            />

            {followUpTone && followUpTone !== "upcoming" && (
              <span className="sr-only">{FOLLOW_UP_LABEL[followUpTone]}: </span>
            )}

            <span className="tabular-nums">
              {registration.nextFollowUpDate ? formatYMDDisplay(registration.nextFollowUpDate) : "Set follow-up"}
            </span>

            {followUpCount > 0 && (
              <span
                className="ml-1 inline-flex items-center gap-1 rounded-full bg-white/70 px-1.5 py-0.5 text-[10px] text-stone-600 ring-1 ring-stone-200"
                title={`${followUpCount} previous follow-up${followUpCount > 1 ? "s" : ""}`}
              >
                <History aria-hidden className="h-3 w-3" />
                {followUpCount}
                <span className="sr-only"> previous follow-ups</span>
              </span>
            )}
          </button>
        </TableCell>

        {/* LEAD OUTCOME */}

        <TableCell data-column="leadOutcome">
          <Select
            value={registration.leadOutcome ?? ""}
            onValueChange={(value) => onLeadOutcomeChange(id, value)}
            disabled={!canEditTable}
          >
            <SelectTrigger
              aria-label={`Lead outcome for ${registration.studentName}`}
              className={cn(selectTriggerBase, "w-[130px]", outcome.text)}
            >
              <div className="flex items-center gap-1.5">
                <SelectValue placeholder="Lead outcome" />
              </div>
            </SelectTrigger>

            <SelectContent>
              {LEAD_OUTCOME_OPTIONS.map((option) => {
                const OptionIcon = OUTCOME_ICONS[option.value as keyof typeof OUTCOME_ICONS] ?? Flag;
                return (
                  <SelectItem key={option.value} value={option.value}>
                    <span className="flex items-center gap-2">
                      <OptionIcon aria-hidden className={cn("h-3.5 w-3.5", leadOutcomeStyle(option.value).text)} />
                      {option.label}
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </TableCell>

        <TableCell data-column="closeRemark" className="min-w-[200px]">
          <InlineRemark
            value={registration.closeRemark || ""}
            label="Lead outcome remark"
            placeholder="Add lead outcome remark…"
            emptyLabel="Add lead outcome remark"
            canEdit={canEditTable}
            onSave={saveClose}
          />
        </TableCell>

        {/* ACTIONS */}

        {!trainerView && !marketingView && (canModify || canDelete) && (
          <TableCell data-column="actions" className="text-right">
            <div className="flex items-center justify-end gap-1 opacity-100">
              {showContact && registration.contactNumber && (
                <a
                  href={phoneHref}
                  aria-label={`Message ${registration.studentName} on WhatsApp`}
                  title="WhatsApp"
                  className={cn(
                    "rounded-lg p-1.5 text-stone-500 transition-colors hover:bg-emerald-50 hover:text-emerald-700",
                    focusRing,
                  )}
                >
                  <Phone aria-hidden className="h-4 w-4" />
                </a>
              )}
              <details className="relative">
                <summary
                  aria-label={`More actions for ${registration.studentName}`}
                  title="More actions"
                  className={cn(
                    "list-none cursor-pointer rounded-lg p-1.5 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 [&::-webkit-details-marker]:hidden",
                    focusRing,
                  )}
                >
                  <MoreHorizontal aria-hidden className="h-4 w-4" />
                </summary>
                <div className="absolute right-0 top-full z-40 mt-1 min-w-44 rounded-lg border border-stone-200 bg-white p-1 text-left shadow-lg">
                  {canAddTrialSlot && !trainerView && (
                    <button
                      type="button"
                      onClick={() => onAddTrialSlot(registration)}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-stone-700 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                    >
                      <CalendarPlus aria-hidden className="h-4 w-4" />
                      {registration.trialDate && registration.trialTime
                        ? "Reschedule trial slot"
                        : "Add trial slot"}
                    </button>
                  )}
                  {canModify && (
                    <button
                      type="button"
                      onClick={() => onFollowUpClick(registration)}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-stone-700 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                    >
                      <CalendarClock aria-hidden className="h-4 w-4" />
                      Add follow-up
                    </button>
                  )}
                </div>
              </details>
              {canModify && (
                <button
                  type="button"
                  onClick={() => onEdit(registration)}
                  aria-label={`Edit ${registration.studentName}`}
                  title="Edit"
                  className={cn(
                    "rounded-lg p-1.5 text-stone-500 transition-colors hover:bg-red-50 hover:text-red-600",
                    focusRing,
                  )}
                >
                  <Pencil aria-hidden className="h-4 w-4" />
                </button>
              )}

              {canDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(registration)}
                  aria-label={`Delete ${registration.studentName}`}
                  title="Delete"
                  className={cn(
                    "rounded-lg p-1.5 text-stone-500 transition-colors hover:bg-red-50 hover:text-red-600",
                    focusRing,
                  )}
                >
                  <Trash2 aria-hidden className="h-4 w-4" />
                </button>
              )}
            </div>
          </TableCell>
        )}
      </TableRow>
      <TableRow className={cn("timeline-row", timelineOpen ? "" : "border-0")}>
        <TableCell
          colSpan={timelineColSpan}
          className={cn("p-0", !timelineOpen && "border-0")}
        >
          <div
            aria-hidden={!timelineOpen}
            className={cn(
              "grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none",
              timelineOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
            )}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="bg-stone-50 p-3">
                <StudentTimelineStrip registration={registration} />
              </div>
            </div>
          </div>
        </TableCell>
      </TableRow>
    </>
  );
}

export const DesktopRow = memo(DesktopRowImpl);
