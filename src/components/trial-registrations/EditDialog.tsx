"use client";

import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { EMPTY_DRAFT } from "@/app/enquire-form/constants";
import { EditDraft, TrialRegistration } from "@/app/enquire-form/types";

type Props = {
  target: TrialRegistration | null;
  onClose: () => void;
  onSave: (target: TrialRegistration, draft: EditDraft) => Promise<boolean>;
};

const PROGRAM_OPTIONS = [
  "Year Long Course",
  "Regular Classes",
  "Competition",
  "Diwali workshop",
  "Camp",
  "Workshop",
];

const REFERRAL_OPTIONS = [
  "Facebook",
  "Instagram",
  "Google Search",
  "Friend / Family",
  "walk-in / Signboard",
];

export function EditDialog({ target, onClose, onSave }: Props) {
  const [draft, setDraft] = useState<EditDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!target) return;
    setDraft({
      studentName: target.studentName || "",
      age: target.age > 0 ? String(target.age) : "",
      contactNumber: target.contactNumber || "",
      email: target.email || "",
      trialDate: target.trialDate || "",
      trialTime: target.trialTime || "",
      location: target.location || "",
      programInterest: target.programInterest || "",
      referralSource: target.referralSource || "",
    });
    setError("");
  }, [target]);

  const handleClose = () => {
    if (!saving) onClose();
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target) return;
    setSaving(true);
    setError("");
    try {
      const ok = await onSave(target, draft);
      if (ok) onClose();
      else setError("Unable to save changes. Please check the details and try again.");
    } catch {
      setError("Unable to save changes. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-0 bg-white p-0 sm:max-w-2xl">
        <div className="bg-gradient-to-br from-[#7f1114] via-[#a81b1e] to-[#e4572e] px-5 py-5 text-white sm:px-7">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold text-white">Edit enquiry</DialogTitle>
          </DialogHeader>
        </div>

        <form onSubmit={handleSave} className="grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
          <section className="grid gap-4 rounded-2xl border border-gray-100 bg-gray-50/60 p-4 sm:col-span-2 sm:grid-cols-2 sm:p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 sm:col-span-2">Student details</h3>
            <label className="grid gap-1.5 text-sm font-medium text-stone-700 sm:col-span-2">
              Child&apos;s name
              <Input value={draft.studentName} maxLength={120} onChange={(event) => setDraft((current) => ({ ...current, studentName: event.target.value }))} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-stone-700">
              Age
              <Input type="number" min={4} max={18} step={1} value={draft.age} onChange={(event) => setDraft((current) => ({ ...current, age: event.target.value }))} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-stone-700">
              Contact number
              <Input type="tel" inputMode="numeric" maxLength={10} value={draft.contactNumber} onChange={(event) => setDraft((current) => ({ ...current, contactNumber: event.target.value }))} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-stone-700 sm:col-span-2">
              Email <span className="text-xs font-normal text-stone-400">(optional)</span>
              <Input type="email" maxLength={254} value={draft.email} onChange={(event) => setDraft((current) => ({ ...current, email: event.target.value }))} />
            </label>
          </section>

          <section className="grid gap-4 rounded-2xl border border-gray-100 bg-gray-50/60 p-4 sm:col-span-2 sm:grid-cols-2 sm:p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 sm:col-span-2">Program and location</h3>
            <label className="grid gap-1.5 text-sm font-medium text-stone-700">
              Program interest
              <select value={draft.programInterest} onChange={(event) => setDraft((current) => ({ ...current, programInterest: event.target.value }))} className="h-11 rounded-md border border-gray-200 bg-white px-3 font-normal outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100">
                <option value="">Select a program</option>
                {PROGRAM_OPTIONS.map((program) => <option key={program} value={program}>{program}</option>)}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-stone-700">
              Neighborhood or city
              <Input maxLength={200} value={draft.location} onChange={(event) => setDraft((current) => ({ ...current, location: event.target.value }))} placeholder="e.g., Kalyani Nagar, Pune" />
            </label>
            <fieldset className="grid gap-2 sm:col-span-2">
              <legend className="mb-1 text-sm font-medium text-stone-700">How did you hear about us?</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {REFERRAL_OPTIONS.map((option) => (
                  <label key={option} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-gray-200 bg-white px-2 py-2 text-xs text-stone-700 hover:border-red-300">
                    <input type="radio" name="editReferralSource" checked={draft.referralSource === option} onChange={() => setDraft((current) => ({ ...current, referralSource: option }))} className="accent-red-700" />
                    {option}
                  </label>
                ))}
                {draft.referralSource && !REFERRAL_OPTIONS.includes(draft.referralSource) && (
                  <label className="flex min-h-10 items-center gap-2 rounded-md border border-gray-200 bg-white px-2 py-2 text-xs text-stone-700">
                    <input type="radio" name="editReferralSource" checked onChange={() => setDraft((current) => ({ ...current, referralSource: "" }))} className="accent-red-700" />
                    {draft.referralSource}
                  </label>
                )}
              </div>
            </fieldset>
          </section>

          <section className="grid gap-4 rounded-2xl border border-gray-100 bg-gray-50/60 p-4 sm:col-span-2 sm:grid-cols-2 sm:p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 sm:col-span-2">Trial schedule</h3>
            <label className="grid gap-1.5 text-sm font-medium text-stone-700">
              Trial date
              <Input type="date" value={draft.trialDate} onChange={(event) => setDraft((current) => ({ ...current, trialDate: event.target.value }))} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-stone-700">
              Trial time
              <Input type="time" step="60" value={draft.trialTime} onChange={(event) => setDraft((current) => ({ ...current, trialTime: event.target.value }))} />
            </label>
          </section>

          {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}

          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={handleClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving} className="bg-red-700 hover:bg-red-800 text-white">
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
