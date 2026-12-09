import React from 'react';
import { CheckCircle2, Clock, Film, PenLine, Star } from 'lucide-react';
import {
  ReviewMediaItem,
  Strain,
  StrainReview,
} from '../types/strain';

interface StrainReviewsSectionProps {
  strain: Strain;
  approvedReviews: StrainReview[];
  pendingReviews: StrainReview[];
  galleryMedia: ReviewMediaItem[];
  onWriteReview: () => void;
  onOpenLightboxById: (mediaId: string) => void;
  onPreviewApproveReview?: (reviewId: string) => void;
  isMobileLayout?: boolean;
}

function formatIndicaLabel(indicaPercent: number): string {
  if (indicaPercent >= 45 && indicaPercent <= 55) return 'Balanced (50/50)';
  if (indicaPercent > 55) return `${indicaPercent}% Indica`;
  return `${100 - indicaPercent}% Sativa`;
}

function formatReviewStructuredLines(
  review: StrainReview,
  isAutoflower: boolean
): { smokeLine: string[]; growLine: string[] } {
  const s = review.structured;
  const smokeLine: string[] = [];
  const growLine: string[] = [];

  if (s.flavors && s.flavors.length > 0) {
    smokeLine.push(`Flavors: ${s.flavors.join(', ')}`);
  }
  if (s.effects && s.effects.length > 0) {
    smokeLine.push(`Effects: ${s.effects.join(', ')}`);
  }
  if (typeof s.indicaPercent === 'number') {
    smokeLine.push(formatIndicaLabel(s.indicaPercent));
  }

  if (s.environment) growLine.push(s.environment);
  if (s.ease) growLine.push(`${s.ease} grow`);
  if (typeof s.durationWeeks === 'number') {
    growLine.push(
      `${s.durationWeeks} wks ${isAutoflower ? 'total' : 'flower'}`
    );
  }
  if (typeof s.yieldGPlant === 'number') {
    growLine.push(`${s.yieldGPlant} g/plant`);
  }
  if (typeof s.heightCm === 'number') {
    growLine.push(`${s.heightCm} cm`);
  }
  if (s.odor) {
    growLine.push(`${s.odor} odor`);
  }

  return { smokeLine, growLine };
}

export const StrainReviewsSection: React.FC<StrainReviewsSectionProps> = ({
  strain,
  approvedReviews,
  pendingReviews,
  galleryMedia,
  onWriteReview,
  onOpenLightboxById,
  onPreviewApproveReview,
  isMobileLayout = false,
}) => {
  const isAutoflower = strain.seedType === 'Autoflower';

  return (
    <section
      aria-label="Community reviews"
      className="rounded-xl bg-[#15181D] border border-white/[0.08] overflow-hidden"
    >
      {/* Header */}
      <div
        className={`px-5 py-4 flex flex-wrap items-center justify-between gap-3 ${
          pendingReviews.length > 0 || approvedReviews.length > 0
            ? 'border-b border-white/[0.07]'
            : ''
        }`}
      >
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold text-[#F3F5F8]">
            Reviews
          </h2>
          <p className="text-xs text-[#969FA9] mt-0.5">
            <span className="tabular-nums">
              {approvedReviews.length === 0
                ? 'None yet. Be the first to share your experience.'
                : `${approvedReviews.length} verified member ${
                    approvedReviews.length === 1 ? 'review' : 'reviews'
                  }`}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onWriteReview}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#0B1410] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
            isMobileLayout ? 'min-h-[44px]' : 'min-h-[38px]'
          }`}
        >
          <PenLine className="w-3.5 h-3.5" />
          <span>Write a review</span>
        </button>
      </div>

      {/* Pending moderation submissions (visible only to the submitting user) */}
      {pendingReviews.length > 0 && (
        <div
          className={`bg-[#111418] divide-y divide-white/[0.06] ${
            approvedReviews.length > 0 ? 'border-b border-white/[0.07]' : ''
          }`}
        >
          {pendingReviews.map((review) => {
            const { smokeLine, growLine } = formatReviewStructuredLines(
              review,
              isAutoflower
            );
            return (
              <div key={review.id} className="px-5 py-4 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>Pending review · Visible only to you</span>
                  </div>

                  {onPreviewApproveReview && (
                    <button
                      type="button"
                      onClick={() => onPreviewApproveReview(review.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 hover:text-emerald-200 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 rounded"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Preview as published</span>
                    </button>
                  )}
                </div>

                <p className="text-xs text-[#8B95A1] leading-relaxed">
                  Your feedback and grow measurements are queued for automated
                  quality screening before going live and updating strain
                  averages.
                </p>

                <div className="flex items-center gap-2 text-xs text-[#A5AEB9]">
                  <span className="font-medium text-[#F3F5F8]">
                    @{review.authorHandle}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-emerald-300">
                    <Star
                      aria-hidden="true"
                      className="w-3 h-3 text-amber-400 fill-amber-400"
                    />
                    {review.rating.toFixed(1)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{review.createdAt}</span>
                </div>

                {review.text && (
                  <p className="text-sm text-[#D0D6DE] leading-relaxed">
                    {review.text}
                  </p>
                )}

                {(smokeLine.length > 0 || growLine.length > 0) && (
                  <div className="flex flex-col gap-1 text-xs text-[#8B95A1]">
                    {smokeLine.length > 0 && <p>{smokeLine.join(' · ')}</p>}
                    {growLine.length > 0 && <p>{growLine.join(' · ')}</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Published Reviews List */}
      {approvedReviews.length > 0 && (
        <ul className="divide-y divide-white/[0.06]">
          {approvedReviews.map((review) => (
              <li key={review.id} className="px-5 py-4 flex flex-col gap-3">
                {/* Author + Rating Header */}
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="text-xs text-[#8B95A1]">
                    <span className="text-sm font-semibold text-[#F3F5F8]">
                      @{review.authorHandle}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>Verified member</span>
                    <span aria-hidden="true"> · </span>
                    <span>{review.createdAt}</span>
                  </div>

                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-emerald-300 shrink-0">
                    <Star
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-amber-400 fill-amber-400 -translate-y-[0.5px]"
                    />
                    {review.rating.toFixed(1)}/5
                  </span>
                </div>

                {/* Review Prose */}
                {review.text && (
                  <p className="text-sm text-[#D0D6DE] leading-relaxed max-w-3xl">
                    {review.text}
                  </p>
                )}

                {/* Attached Media Strip */}
                {review.media.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {review.media.map((item) => {
                      const inGallery = galleryMedia.some(
                        (g) => g.id === item.id
                      );
                      const thumbSrc =
                        item.type === 'video'
                          ? (item.posterUrl ?? item.url)
                          : item.url;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (inGallery) onOpenLightboxById(item.id);
                          }}
                          className="group relative w-24 h-[72px] rounded-lg overflow-hidden bg-[#111418] border border-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                        >
                          {item.type === 'video' &&
                          item.url.startsWith('blob:') &&
                          !item.posterUrl ? (
                            <video
                              src={item.url}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <img
                              src={thumbSrc}
                              alt={
                                item.caption ??
                                `Review media by ${review.authorHandle}`
                              }
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          )}
                          {item.type === 'video' && (
                            <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-black/75 text-[10px] font-mono text-[#F3F5F8]">
                              <Film className="w-2.5 h-2.5" />
                              {item.durationLabel ?? 'Clip'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </li>
          ))}
        </ul>
      )}
    </section>
  );
};
