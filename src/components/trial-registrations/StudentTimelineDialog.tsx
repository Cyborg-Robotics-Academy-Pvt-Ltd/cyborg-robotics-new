"use client";

import { useState } from "react";
import { Copy, GraduationCap, History, Mail, MapPin, MessageCircle, MessageSquareText, Phone, UserRound, X } from "lucide-react";
import type { TrialRegistration, LeadTemp, LeadOutcome } from "@/app/enquire-form/types";
import { formatTrialTime, formatYMDDisplay, initials, leadOutcomeLabel, statusLabel } from "@/app/enquire-form/utils";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Props = {
  registration: TrialRegistration | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLeadTempChange: (id: string, value: LeadTemp) => Promise<void>;
  onLeadOutcomeChange: (id: string, value: LeadOutcome) => Promise<void>;
  onFollowUp: (registration: TrialRegistration) => void;
};

export function StudentTimelineDialog({ registration, open, onOpenChange, onLeadTempChange, onLeadOutcomeChange, onFollowUp }: Props) {
  const [copied, setCopied] = useState("");
  if (!registration) return null;

  const copy = async (label: string, value: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopied(label);
    window.setTimeout(() => setCopied(""), 1600);
  };
  const events = [
    { key: "enquiry", title: "Enquiry received", date: registration.createdAt || registration.dateOfRegistration, detail: [registration.referralSource && `Source: ${registration.referralSource}`, registration.remark].filter(Boolean).join(" · ") || "Enquiry added" },
    ...(registration.requestedTrialDate ? [{ key: "requested-trial", title: "Trial requested", date: registration.requestedTrialDate, detail: registration.requestedTrialTime ? formatTrialTime(registration.requestedTrialTime) : "Time not provided" }] : []),
    ...(registration.trialDate ? [{ key: "trial", title: "Trial booking", date: registration.trialDate, detail: `${registration.trialTime ? formatTrialTime(registration.trialTime) : "Time not set"} · ${statusLabel(registration.status)}` }] : []),
    ...(registration.activityHistory || []).map((event) => ({ key: event.id, title: event.field, date: event.createdAt, detail: `${String(event.oldValue || "Not set")} → ${String(event.newValue || "Not set")}${event.updatedBy ? ` · ${event.updatedBy}` : ""}` })),
    ...(registration.followUpHistory || []).map((entry, index) => ({ key: `followup-${index}`, title: "Follow-up / note", date: entry.createdAt || entry.date, detail: entry.remark || `Follow-up scheduled for ${formatYMDDisplay(entry.date)}` })),
  ].sort((a, b) => new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime());
  const hasTrialSlot = Boolean(registration.trialDate && registration.trialTime);
  const sessionType = registration.trialMode === "offline" ? "Offline" : "Online";
  const whatsappDigits = registration.contactNumber.replace(/\D/g, "");
  const whatsappPhone = whatsappDigits.length === 10 ? `91${whatsappDigits}` : whatsappDigits;
  const whatsappMessage = hasTrialSlot
    ? `Dear Parent,\n\nGreetings of the day!\n\nYour trial session at Cyborg Robotics Academy Pvt. Ltd. has been successfully booked and confirmed.\n\n*Booking Details:*\n\n- *Student Name:* ${registration.studentName}\n- *Age:* ${registration.age} Years\n- - *Date & Time:* ${formatYMDDisplay(registration.trialDate)} at ${formatTrialTime(registration.trialTime)}\n- *Session Type:* ${sessionType}\n\n*Center Location:* https://maps.app.goo.gl/e3w7MNEqsFQQXDLGA\n\nWe look forward to welcoming you!\n\nIf you need any assistance or have questions before your session, please feel free to call us at *9175159292*.\n\nWith Gratitude,\n*Sales Team*`
    : `Dear Parent,\n\nThank you for showing interest in CYBORG ROBOTICS ACADEMY PVT LTD!!!\n\nWe noticed that you have not booked the FREE trial session yet.\n\nWe would love to have ${registration.studentName} experience our hands-on robotics and coding classes!\n\nIf you have any questions about batches, age groups or schedules, please feel free to reply here or call us at 9175159292.\n\nWe’re happy to help you pick a convenient slot.\n\nWith Gratitude,\nSales Team!\nwww.cyborgrobotics.in`;

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent showCloseButton={false} className="max-h-[92vh] gap-0 overflow-y-auto border-stone-200 bg-[#faf9f7] p-0 shadow-2xl sm:max-w-3xl">
      <div className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 px-5 py-4 backdrop-blur sm:px-7">
        <DialogClose aria-label="Close enquiry details" className="absolute right-4 top-4 z-20 rounded-full border border-stone-200 bg-white p-2 text-stone-500 shadow-sm transition hover:border-[#942D2E]/30 hover:bg-[#942D2E]/5 hover:text-[#942D2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#942D2E]/40 sm:right-6">
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </DialogClose>
        <DialogHeader>
          <DialogTitle className="flex items-start gap-3 pr-7 text-left">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#942D2E] text-sm font-bold text-white shadow-sm">{initials(registration.studentName || "Student")}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-lg font-semibold text-stone-900">{registration.studentName || "Student"}<span className="ml-2 text-sm font-normal text-stone-500">Age {registration.age || "—"}</span></span>
              <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal text-stone-500"><span>{registration.programInterest || "Program not set"}</span><span>·</span><span>{registration.locationName || registration.location || "Location not set"}</span><span>·</span><span>{registration.referralSource || "Direct enquiry"}</span></span></span>
            <span className="shrink-0 rounded-full border border-[#942D2E]/15 bg-[#942D2E]/[0.07] px-2.5 py-1 text-[11px] font-semibold text-[#942D2E]">{statusLabel(registration.status)}</span>
          </DialogTitle>
        </DialogHeader>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={`tel:${registration.contactNumber}`} className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 shadow-sm transition hover:border-stone-300 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#942D2E]/30"><Phone className="h-3.5 w-3.5 text-[#942D2E]" />Call</a>
          {whatsappPhone && <a href={`https://wa.me/${whatsappPhone}?text=${encodeURIComponent(whatsappMessage)}`} target="_blank" rel="noreferrer" aria-label={`Message ${registration.studentName} on WhatsApp (opens in a new tab)`} className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 shadow-sm transition hover:border-stone-300 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#942D2E]/30"><MessageCircle className="h-3.5 w-3.5 text-[#942D2E]" />WhatsApp</a>}
          {registration.email && <a href={`mailto:${registration.email}`} className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 shadow-sm transition hover:border-stone-300 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#942D2E]/30"><Mail className="h-3.5 w-3.5 text-[#942D2E]" />Email</a>}
        </div>
      </div>
      <div className="space-y-4 px-4 py-5 sm:px-7">
        <section aria-label="Parent contact" className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"><h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-stone-800"><UserRound className="h-4 w-4 text-[#942D2E]" />Parent contact</h3><div className="grid gap-2 sm:grid-cols-2">{[["Mobile", registration.contactNumber], ["Email", registration.email]].map(([label, value]) => <div key={label} className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-stone-100 bg-stone-50/70 px-3 py-2.5"><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">{label}</p><p className="truncate text-sm font-medium text-stone-800">{value || "Not provided"}</p></div><button type="button" disabled={!value} onClick={() => void copy(label, value)} aria-label={`Copy ${label.toLowerCase()}`} className="rounded-lg p-2 text-stone-500 transition hover:bg-white hover:text-[#942D2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#942D2E]/30 disabled:opacity-40"><Copy className="h-4 w-4" /></button></div>)}</div>{copied && <p role="status" className="mt-2 text-xs font-medium text-[#942D2E]">{copied} copied to clipboard</p>}</section>
        <section aria-label="Lead management" className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"><h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-stone-800"><GraduationCap className="h-4 w-4 text-[#942D2E]" />Lead management</h3><div className="grid gap-3 sm:grid-cols-3"><label className="text-[11px] font-semibold text-stone-500">Lead temperature<select aria-label="Lead temperature" value={registration.leadTemp} onChange={(event) => void onLeadTempChange(registration.id, event.target.value as LeadTemp)} className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm font-medium text-stone-800 outline-none transition focus:border-[#942D2E]/50 focus:ring-2 focus:ring-[#942D2E]/10"><option value="">Not set</option><option value="hot">Hot</option><option value="warm">Warm</option><option value="cold">Cold</option></select></label><label className="text-[11px] font-semibold text-stone-500">Lead outcome<select aria-label="Lead outcome" value={registration.leadOutcome} onChange={(event) => void onLeadOutcomeChange(registration.id, event.target.value as LeadOutcome)} className="mt-1.5 h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm font-medium text-stone-800 outline-none transition focus:border-[#942D2E]/50 focus:ring-2 focus:ring-[#942D2E]/10"><option value="">Not set</option><option value="opened">Opened</option><option value="closed">Closed</option><option value="nurture">Nurture</option><option value="later">Later</option><option value="joined">Joined</option></select></label><div className="flex items-end"><button type="button" onClick={() => onFollowUp(registration)} className="h-10 w-full rounded-lg border border-stone-200 px-3 text-sm font-semibold text-stone-700 transition hover:border-[#942D2E]/30 hover:bg-[#942D2E]/[0.03] hover:text-[#942D2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#942D2E]/30">Schedule follow-up</button></div></div></section>
        <section aria-label="Activity timeline" className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"><h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-800"><History className="h-4 w-4 text-[#942D2E]" />Activity <span className="ml-auto rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-500">{events.length}</span></h3><ol className="space-y-4 border-l border-stone-200 pl-4">{events.map((event) => <li key={event.key} className="relative"><span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#942D2E] ring-1 ring-[#942D2E]/20" /><p className="text-sm font-semibold text-stone-800">{event.title}</p><p className="mt-1 text-xs leading-5 text-stone-600">{event.detail}</p><p className="mt-1 text-[10px] font-medium text-stone-400">{event.date ? new Date(event.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Date not recorded"}</p></li>)}</ol><button type="button" onClick={() => onFollowUp(registration)} className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#942D2E]/15 bg-[#942D2E]/[0.04] px-3 py-2 text-xs font-semibold text-[#942D2E] transition hover:bg-[#942D2E]/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#942D2E]/30"><MessageSquareText className="h-3.5 w-3.5" />Add note</button></section>
        {registration.remark && <p className="border-t border-stone-100 pt-3 text-xs leading-5 text-stone-500"><MapPin className="mr-1 inline h-3.5 w-3.5" />Enquiry remark: {registration.remark}</p>}
      </div>
    </DialogContent>
  </Dialog>;
}
