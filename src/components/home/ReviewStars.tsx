import { Star } from "lucide-react";

export default function ReviewStars({ rating, className = "h-[25px] w-[25px]" }: {
  rating: number;
  className?: string;
}) {
  const boundedRating = Math.max(0, Math.min(5, rating));

  return (
    <span aria-hidden="true" className="inline-flex gap-0.5 text-[#b45309]">
      {Array.from({ length: 5 }, (_, index) => {
        const fillPercent = Math.max(0, Math.min(1, boundedRating - index)) * 100;
        // Lucide's star path has transparent side padding, so scale the clip
        // to the painted path width to make fractional ratings visible.
        const clipPercent = fillPercent === 0 ? 0 : 9 + fillPercent * 0.82;
        return (
          <span key={index} className={`relative inline-block shrink-0 ${className}`}>
            <Star className={`absolute inset-0 ${className} fill-gray-200 stroke-gray-300`} />
            <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${clipPercent}%` }}>
              <Star className={`absolute left-0 top-0 ${className} fill-current stroke-0`} />
            </span>
          </span>
        );
      })}
    </span>
  );
}
