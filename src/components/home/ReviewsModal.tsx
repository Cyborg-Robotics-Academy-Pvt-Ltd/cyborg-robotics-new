"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import type { Review } from "./reviews";
import { GOOGLE_RATING, GOOGLE_TOTAL_REVIEWS } from "./reviews-config";
import ReviewCard from "./ReviewCard";
import ReviewStars from "./ReviewStars";

export default function ReviewsModal({ reviews, open, onClose }: {
  reviews: readonly Review[];
  open: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onCancel={(event) => { event.preventDefault(); dialogRef.current?.close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) dialogRef.current?.close(); }}
      aria-labelledby="reviews-dialog-title"
      className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-6xl overflow-hidden rounded-3xl bg-white p-0 text-gray-900 shadow-[0_24px_80px_rgba(0,0,0,0.3)] backdrop:bg-slate-950/65"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-gray-200 bg-white/95 px-5 py-4 backdrop-blur-md sm:px-7 sm:py-5">
        <div className="min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8d0f11]">Cyborg Robotics Academy</span>
          <h2 id="reviews-dialog-title" className="mt-0.5 text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">What people are saying</h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-600">
            <strong className="text-gray-950">{GOOGLE_RATING}</strong><ReviewStars rating={GOOGLE_RATING} className="h-5 w-5" />
            <span>Overall rating from {GOOGLE_TOTAL_REVIEWS} Google reviews · {reviews.length} shown</span>
          </div>
        </div>
        <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close reviews" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 transition hover:border-red-200 hover:bg-red-50 hover:text-[#8d0f11] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700">
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </header>
      <ul className="grid max-h-[calc(92dvh-120px)] list-none gap-3 overflow-y-auto bg-slate-50/80 p-4 sm:grid-cols-2 sm:gap-4 sm:p-6 lg:grid-cols-3">
        {reviews.map((review) => <ReviewCard key={review.id} review={review} />)}
      </ul>
    </dialog>
  );
}
