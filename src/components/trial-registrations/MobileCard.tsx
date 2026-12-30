"use client";

import React, { useState } from "react";
import {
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
  History,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Thermometer,
  Trash2,
  X,
} from "lucide-react";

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
  statusStyle,
  statusLabel,
} from "@/app/enquire-form/utils";
import { TrialRegistration } from "@/app/enquire-form/types";
import { StudentTimelineStrip } from "./StudentTimelineStrip";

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

type Props = {
  registration: TrialRegistration;
  canModify: boolean;
  density: "comfortable" | "compact";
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
  onCounsellorRemarkSave: (id: string, value: string) => void;
  onCloseRemarkSave: (id: string, value: string) => void;
  onFollowUpClick: (registration: TrialRegistration) => void;
  onAddTrialSlot: (registration: TrialRegistration) => void;
  onSendTrialMeetingEmail: (id: string) => Promise<boolean>;
  onEdit: (registration: TrialRegistration) => void;
  onDelete: (registration: TrialRegistration) => void;
};

export function MobileCard({
  registration,
  canModify,
  density,
  trainerView,
  marketingView,
  showContact,
  openTimelineId,
  onTimelineToggle,
  onViewDetails,
  canAddTrialSlot,
  canDelete,
  onStatusChange,
  onSalesSelectedCenterChange,
  onLeadTempChange,
  onLeadOutcomeChange,
  onCounsellorRemarkSave,
  onCloseRemarkSave,
  onFollowUpClick,
  onAddTrialSlot,
  onSendTrialMeetingEmail,
  onEdit,
  onDelete,
}: Props) {
  const timelineOpen = openTimelineId === registration.id;
  const [editingCounsellor, setEditingCounsellor] = useState(false);
  const [counsellorValue, setCounsellorValue] = useState(
    registration.counsellorRemark || "",
  );

  const [editingClose, setEditingClose] = useState(false);
  const [closeValue, setCloseValue] = useState(registration.closeRemark || "");
  const [sendingTrialEmail, setSendingTrialEmail] = useState(false);

  const status = statusStyle(registration.status || "booked");
  const hasTrialSlot = Boolean(registration.trialDate && registration.trialTime);
  const sessionType = registration.trialMode === "offline" ? "Offline" : "Online";
  const bookedCenter = OFFLINE_CENTERS.find((center) => center.id === registration.locationId);
  const whatsappMessage = hasTrialSlot
    ? `Dear Parent,\n\nGreetings of the day!\n\nYour trial session at Cyborg Robotics Academy Pvt. Ltd. has been successfully booked and confirmed.\n\n*Booking Details:*\n\n- *Student Name:* ${registration.studentName}\n- *Age:* ${registration.age} Years\n- - *Date & Time:* ${formatYMDDisplay(registration.trialDate)} at ${formatTrialTime(registration.trialTime)}\n- *Session Type:* ${sessionType}\n\n*Center Location:* https://maps.app.goo.gl/e3w7MNEqsFQQXDLGA\n\nWe look forward to welcoming you!\n\nIf you need any assistance or have questions before your session, please feel free to call us at *9175159292*.\n\nWith Gratitude,\n*Sales Team*`
    : `Dear Parent,\n\nThank you for showing interest in CYBORG ROBOTICS ACADEMY PVT LTD!!!\n\nWe noticed that you have not booked the FREE trial session yet.\n\nWe would love to have ${registration.studentName} experience our hands-on robotics and coding classes!\n\nIf you have any questions about batches, age groups or schedules, please feel free to reply here or call us at 9175159292.\n\nWe’re happy to help you pick a convenient slot.\n\nWith Gratitude,\nSales Team!\nwww.cyborgrobotics.in`;
  const whatsappNumber = registration.contactNumber.replace(/\D/g, "");
  const whatsappPhone = whatsappNumber.length === 10 ? `91${whatsappNumber}` : whatsappNumber;
  const phoneHref = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(whatsappMessage)}`;
  const displayedStatus = hasTrialSlot ? registration.status || "" : "";
  const StatusIcon = STATUS_ICONS[registration.status as keyof typeof STATUS_ICONS] ?? CircleDot;
  const temp = leadTempStyle(registration.leadTemp);
  const outcome = leadOutcomeStyle(registration.leadOutcome);

  const locationType = getLocationType(registration);
  const displayLocation = getDisplayLocation(registration);

  const isShow = registration.status === "show";

  const saveCounsellor = () => {
    onCounsellorRemarkSave(registration.id, counsellorValue);
    setEditingCounsellor(false);
  };

  const cancelCounsellor = () => {
    setEditingCounsellor(false);
    setCounsellorValue(registration.counsellorRemark || "");
  };

  const saveClose = () => {
    onCloseRemarkSave(registration.id, closeValue);
    setEditingClose(false);
  };

  const cancelClose = () => {
    setEditingClose(false);
    setCloseValue(registration.closeRemark || "");
  };

  const sendTrialEmail = async () => {
    setSendingTrialEmail(true);
    await onSendTrialMeetingEmail(registration.id);
    setSendingTrialEmail(false);
  };

  return (
    <div className={`rounded-xl border border-stone-200 bg-white ${density === "compact" ? "p-3" : "p-4"} shadow-sm`}>
      {/* HEADER */}

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-800 text-xs font-semibold text-white",
            )}
          >
            {initials(registration.studentName)}
          </div>

          <div>
            <p className="flex flex-wrap items-center gap-2 font-medium text-stone-900">
              {registration.studentName}
            </p>
            <p className="text-xs text-stone-400">Age {registration.age}</p>
            {registration.createdAt > 0 && (
              <p className="mt-0.5 text-xs text-stone-400">
                {new Date(registration.createdAt).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
            )}
            <button
              type="button"
              onClick={() => onTimelineToggle(registration.id)}
              aria-expanded={timelineOpen}
              aria-label={`${timelineOpen ? "Hide" : "View"} ${registration.studentName}'s timeline`}
              title="Student timeline"
              className="mt-1 inline-flex items-center gap-1 rounded-md py-0.5 text-xs font-medium text-stone-600 hover:text-red-600"
            >
              <History className="h-3.5 w-3.5" />
              Timeline
            </button>
            <button type="button" onClick={() => onViewDetails(registration)} className="ml-2 mt-1 rounded-md py-0.5 text-xs font-medium text-red-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40">
              View details
            </button>
          </div>
        </div>

        <div className="flex gap-1">
          {canModify && !marketingView && (
            <button
              type="button"
              onClick={() => onEdit(registration)}
              aria-label={`Edit ${registration.studentName}`}
              className="rounded-md p-1.5 text-stone-400 hover:bg-stone-100 hover:text-red-600"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}

          {canDelete && !trainerView && (
            <button
              type="button"
              onClick={() => onDelete(registration)}
              aria-label={`Delete ${registration.studentName}`}
              className="rounded-md p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div
        aria-hidden={!timelineOpen}
        className={`grid overflow-hidden transition-[grid-template-rows,opacity,margin] duration-300 ease-in-out motion-reduce:transition-none ${timelineOpen
          ? "mt-3 grid-rows-[1fr] opacity-100"
          : "mt-0 grid-rows-[0fr] opacity-0"
          }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="rounded-lg border border-stone-200 bg-stone-50 p-2">
            <StudentTimelineStrip registration={registration} />
          </div>
        </div>
      </div>

      {/* TRIAL STATUS */}

      <div className="mt-4">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-400">
          Trial Status
        </p>

        <Select
          value={displayedStatus || "__blank__"}
          onValueChange={(value) => onStatusChange(registration.id, value === "__blank__" ? "" : value)}
          disabled={!canModify}
        >
          <SelectTrigger
            aria-label={`Trial status for ${registration.studentName}`}
            className={cn(
              "h-9 w-full border-stone-200 bg-stone-50",
              hasTrialSlot ? status.text : "text-stone-400",
            )}
          >
            <div className="flex items-center gap-2">
              {hasTrialSlot && <StatusIcon aria-hidden className="h-4 w-4 shrink-0" />}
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
      </div>

      {/* COUNSELLOR REMARK — only when status === show */}

      {!trainerView && isShow && (
        <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 p-3">
          {editingCounsellor && canModify ? (
            <div className="space-y-2">
              <Input
                autoFocus
                value={counsellorValue}
                onChange={(event) => setCounsellorValue(event.target.value)}
                placeholder="Add counsellor remark..."
                className="bg-white"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelCounsellor}
                  className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={saveCounsellor}
                  className="inline-flex items-center gap-1 rounded-md bg-red-600 px-3 py-1.5 text-xs text-white"
                >
                  <Check className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>

            </div>
          ) : canModify ? (
            <button
              type="button"
              onClick={() => setEditingCounsellor(true)}
              className="flex w-full items-start justify-between gap-3 text-left"
            >
              <div className="flex gap-2">
                <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                    Counsellor Remark
                  </p>

                  <p
                    className={cn(
                      "mt-1 text-sm",
                      registration.counsellorRemark
                        ? "text-stone-700"
                        : "italic text-stone-400",
                    )}
                  >
                    {registration.counsellorRemark || "Click to add remark"}
                  </p>
                </div>
              </div>

              <Pencil className="h-4 w-4 shrink-0 text-stone-300" />
            </button>
          ) : (
            <div className="flex items-start gap-2 text-left">
              <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                  Counsellor Remark
                </p>
                <p
                  className={cn(
                    "mt-1 text-sm",
                    registration.counsellorRemark
                      ? "text-stone-700"
                      : "italic text-stone-400",
                  )}
                >
                  {registration.counsellorRemark || "No remark"}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* LEAD TEMP + LEAD OUTCOME */}

      {!trainerView && <div className="mt-3 grid grid-cols-2 gap-2">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-400">
            Lead Temp
          </p>

          <Select
            value={registration.leadTemp}
            onValueChange={(value) => onLeadTempChange(registration.id, value)}
            disabled={!canModify}
          >
            <SelectTrigger
              className={cn(
                "h-9 w-full border-stone-200 bg-stone-50",
                temp.text,
              )}
            >
              <div className="flex items-center gap-1.5">
                <Thermometer className="h-3.5 w-3.5" />
                <SelectValue placeholder="Lead Temp" />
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
        </div>

        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-400">
            Lead Outcome
          </p>

          <Select
            value={registration.leadOutcome}
            onValueChange={(value) =>
              onLeadOutcomeChange(registration.id, value)
            }
            disabled={!canModify}
          >
            <SelectTrigger
              className={cn(
                "h-9 w-full border-stone-200 bg-stone-50",
                outcome.text,
              )}
            >
              <div className="flex items-center gap-1.5">
                <SelectValue placeholder="Lead Outcome" />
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
        </div>
      </div>}

      {!trainerView && (
        <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 p-3">
          {editingClose && canModify ? (
            <div className="space-y-2">
              <Input
                autoFocus
                value={closeValue}
                onChange={(event) => setCloseValue(event.target.value)}
                placeholder="Add lead outcome remark..."
                className="bg-white"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelClose}
                  className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={saveClose}
                  className="inline-flex items-center gap-1 rounded-md bg-red-600 px-3 py-1.5 text-xs text-white"
                >
                  <Check className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>
            </div>
          ) : canModify ? (
            <button
              type="button"
              onClick={() => setEditingClose(true)}
              className="flex w-full items-start justify-between gap-3 text-left"
            >
              <div className="flex gap-2">
                <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                    Lead Outcome Remark
                  </p>

                  <p
                    className={cn(
                      "mt-1 text-sm",
                      registration.closeRemark
                        ? "text-stone-700"
                        : "italic text-stone-400",
                    )}
                  >
                    {registration.closeRemark || "Click to add remark"}
                  </p>
                </div>
              </div>

              <Pencil className="h-4 w-4 shrink-0 text-stone-300" />
            </button>
          ) : (
            <div className="flex items-start gap-2 text-left">
              <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                  Lead Outcome Remark
                </p>
                <p
                  className={cn(
                    "mt-1 text-sm",
                    registration.closeRemark
                      ? "text-stone-700"
                      : "italic text-stone-400",
                  )}
                >
                  {registration.closeRemark || "No remark"}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* DETAILS */}

      <div className="mt-4 space-y-2 text-sm text-stone-500">
        {showContact && !trainerView && (
          <>
            <a
              href={`mailto:${registration.email}`}
              className="flex items-center gap-2 hover:text-red-600"
            >
              <Mail className="h-4 w-4 shrink-0" />
              <span className="truncate">{registration.email}</span>
            </a>

            <a
              href={phoneHref}
              className="flex items-center gap-2 hover:text-red-600"
            >
              <Phone className="h-4 w-4 shrink-0" />
              {registration.contactNumber}
            </a>
          </>
        )}

        <div className="flex items-center gap-2">
          {registration.trialDate && registration.trialTime ? (
            <div className="flex flex-col items-start gap-1.5">
              <span className="inline-flex items-center gap-2 rounded-md border border-red-100 bg-red-50 px-2 py-1 text-red-900">
                <Calendar className="h-4 w-4 shrink-0 text-red-600" />
                <span className="font-medium">
                  {formatYMDDisplay(registration.trialDate)} · {formatTrialTime(registration.trialTime)}
                </span>
              </span>
              {registration.trialMode === "online" && registration.trialMeetingLink && (
                <a
                  href={registration.trialMeetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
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
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {sendingTrialEmail ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Mail className="h-3.5 w-3.5" />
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
              className="inline-flex items-center gap-2 rounded-md border border-dashed border-red-300 px-2 py-1 font-medium text-red-700 hover:bg-red-50"
            >
              <CalendarPlus className="h-4 w-4 shrink-0" />
              Add trial slot
            </button>
          ) : (
            <span className="text-stone-400">No trial slot</span>
          )}
        </div>

        <div>
          <span className="font-medium text-stone-700">Program: </span>
          {registration.programInterest || "Not provided"}
        </div>

        {!trainerView && <div>
          <span className="font-medium text-stone-700">Heard about us: </span>
          {registration.referralSource || "Not provided"}
        </div>}

        {!trainerView && registration.remark && (
          <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-400">
              Enquiry Remark
            </p>
            <p className="whitespace-pre-wrap text-sm text-stone-700">
              {formatTrialScheduleRemark(registration.remark)}
            </p>
          </div>
        )}

        {/* LOCATION */}

        {trainerView ? (
          <div className="flex items-center gap-2">
            {locationType === "online" ? (
              <Globe className="h-4 w-4 shrink-0 text-blue-500" />
            ) : (
              <MapPin className="h-4 w-4 shrink-0 text-red-500" />
            )}
            <span className="font-medium capitalize text-stone-700">
              {locationType}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {locationType === "online" ? (
              <Globe className="h-4 w-4 shrink-0 text-blue-500" />
            ) : (
              <MapPin className="h-4 w-4 shrink-0 text-red-500" />
            )}

            <div>
              <span className="font-medium text-stone-700">
                {displayLocation}
              </span>
              <span className="ml-2 text-xs capitalize text-stone-400">
                ({locationType})
              </span>
            </div>
          </div>
        )}

        {!trainerView && registration.preferredCenter && (
          <div className="flex flex-wrap items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-red-500" />
            <span>
              {registration.preferredCenter === "kalyani-nagar"
                ? "Kalyani Nagar HQ trial"
                : "Unable to visit HQ"}
            </span>
            {registration.preferredCenter && (
              <Select
                value={registration.salesSelectedCenter ?? "unselected"}
                onValueChange={(value) =>
                  onSalesSelectedCenterChange(
                    registration.id,
                    value === "unselected" ? null : value,
                  )
                }
                disabled={!canModify}
              >
                <SelectTrigger
                  aria-label={`Center selected after sales call for ${registration.studentName}`}
                  className="h-8 w-[190px]"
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
            )}
          </div>
        )}

        {/* NEXT FOLLOW-UP */}
        {!trainerView && <button
          type="button"
          onClick={() => onFollowUpClick(registration)}
          disabled={!canModify}
          className={cn(
            "flex items-center gap-2",
            canModify && "hover:text-red-600",
            !canModify && "cursor-default",
          )}
        >
          <CalendarClock className="h-4 w-4 shrink-0" />

          <span className="tabular-nums">
            {registration.nextFollowUpDate ? formatYMDDisplay(registration.nextFollowUpDate) : "Set follow-up"}
          </span>

          {registration.followUpHistory?.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-500">
              <History className="h-3 w-3" />
              {registration.followUpHistory.length}
            </span>
          )}
        </button>}
      </div>
    </div>
  );
}
