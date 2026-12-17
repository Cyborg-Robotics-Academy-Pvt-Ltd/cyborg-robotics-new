"use client";

import Image from "next/image";
import { useState } from "react";
import ReviewsModal from "./ReviewsModal";
import { ALL_REVIEWS } from "./reviews";
import ReviewStars from "./ReviewStars";
import { GOOGLE_RATING, GOOGLE_TOTAL_REVIEWS } from "./reviews-config";

export default function CyborgReviewsSection() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-4 z-40">
        <div className="rounded-full bg-gradient-to-r from-red-700 via-amber-500 to-red-700 p-px shadow-[0_8px_28px_rgba(15,23,42,0.22)] sm:p-[1.5px]">
          <button
            type="button"
            aria-label={`Open Google reviews. Rated ${GOOGLE_RATING} out of 5 from ${GOOGLE_TOTAL_REVIEWS} reviews`}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className="group relative inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-2 transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:gap-2.5 sm:px-3.5 sm:py-2.5"
          >
            <Image src="/assets/social-icons/Google1.png" alt="" width={40} height={40} className="h-7 w-7 sm:h-10 sm:w-10" />

            <span className="flex flex-col items-start leading-none">
              <span className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-gray-900 sm:text-base">{GOOGLE_RATING}</span>
                <ReviewStars rating={GOOGLE_RATING} className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              </span>
              <span className="mt-1 hidden text-[11px] font-medium text-gray-600 sm:block">
                {GOOGLE_TOTAL_REVIEWS} Google reviews
              </span>
            </span>

            <span
              aria-hidden="true"
              className="hidden max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold text-red-800 opacity-0 transition-all duration-300 group-hover:max-w-[7rem] group-hover:opacity-100 group-focus-visible:max-w-[7rem] group-focus-visible:opacity-100 motion-reduce:transition-none sm:block"
            >
              Read reviews
            </span>
          </button>
        </div>
      </div>

      <ReviewsModal reviews={ALL_REVIEWS} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
