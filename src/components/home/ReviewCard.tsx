import { ExternalLink, Quote, Star } from "lucide-react";
import type { Review } from "./reviews";
import { GOOGLE_LISTING_URL } from "./reviews-config";

export default function ReviewCard({ review }: { review: Review }) {
  const initials = review.author
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <li className="h-full">
      <figure className="group flex h-full min-h-60 flex-col rounded-2xl border border-gray-200/80 bg-white p-5 shadow-[0_8px_28px_rgba(15,23,42,0.045)] transition duration-200 hover:-translate-y-1 hover:border-red-200 hover:shadow-[0_16px_36px_rgba(141,15,17,0.09)] sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <span className="sr-only">{review.rating} out of 5 stars</span>
          <span aria-hidden="true" className="inline-flex gap-0.5 text-[#b45309]">
            {Array.from({ length: review.rating }, (_, index) => (
              <Star key={index} className="h-4 w-4 fill-current" />
            ))}
          </span>
          <Quote aria-hidden="true" className="h-6 w-6 text-red-200 transition group-hover:text-red-300" />
        </div>

        <blockquote className="flex-1 text-sm leading-7 text-gray-700">
          <p>{review.text}</p>
        </blockquote>

        <figcaption className="mt-5 flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-50 to-orange-100 text-sm font-bold text-[#8d0f11]">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">{review.author}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <time className="text-xs text-gray-500">{review.timeAgo}</time>
                {review.role && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-[#8d0f11]">{review.role}</span>}
              </div>
            </div>
          </div>
          <a
            href={GOOGLE_LISTING_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View ${review.author}'s review on Google`}
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-gray-500 transition hover:bg-gray-50 hover:text-[#8d0f11] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
          >
            Google <ExternalLink aria-hidden="true" className="h-3 w-3" />
          </a>
        </figcaption>
      </figure>
    </li>
  );
}
