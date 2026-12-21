import Link from 'next/link';
import { getAuthUser } from '@/lib/auth';
import { authPath } from '@/lib/auth-next';
import { getOwnReview, type OwnReview } from '@/lib/reviews';
import { strainReviewPath } from '@/lib/strain-url';
import type { PublicReview } from '@/lib/reviews-read';
import {
  formatDisplayDate,
  formatDurationLabel,
  formatMediaStage,
} from '@/lib/strain-display';
import { ReviewMediaStrip, type GalleryMediaItem } from './media-gallery';

/**
 * Reviews section, ported from the mockup's StrainReviewsSection.
 *
 * Shows the CTA to the dedicated review page, the signed-in author's pending
 * submission (visible only to them), and the approved community reviews.
 * Split into its own Suspense-friendly module because it reads the auth cookie.
 */

interface Props {
  strainId: string;
  strainName: string;
  breederSlug: string;
  strainSlug: string;
  reviews: PublicReview[];
  reviewCount: number;
  seedType: string | null;
}

function PenIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 20h4.2L19 9.2a2.1 2.1 0 0 0 0-3L17.8 5a2.1 2.1 0 0 0-3 0L4 15.8V20Z" />
      <path d="m13.4 6.4 4.2 4.2" />
    </svg>
  );
}

function StarIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9L12 2.5Z" />
    </svg>
  );
}

function ClockIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function handleLabel(handle: string): string {
  return handle.startsWith('@') ? handle : `@${handle}`;
}

const titleCase = (value: string) =>
  value.length > 0 ? value[0].toUpperCase() + value.slice(1) : value;

const humanize = (value: string) => titleCase(value.replace(/-/g, ' '));

function formatBalance(sativaPercent: number): string {
  if (sativaPercent >= 45 && sativaPercent <= 55) return 'Balanced (50/50)';
  if (sativaPercent > 55) return `${sativaPercent}% Sativa`;
  return `${100 - sativaPercent}% Indica`;
}

function splitLikedTraits(keys: string[]) {
  const flavors: string[] = [];
  const effects: string[] = [];
  for (const key of keys) {
    if (key.startsWith('flavor:')) flavors.push(humanize(key.slice(7)));
    else if (key.startsWith('effect:')) effects.push(humanize(key.slice(7)));
  }
  return { flavors, effects };
}

function formatOdor(odor: string | null): string | null {
  if (odor === 'low') return 'Weak odor';
  if (odor === 'medium') return 'Medium odor';
  if (odor === 'high') return 'Strong odor';
  return null;
}

function structuredLines(input: {
  likedTraits: string[];
  sativaPerceivedPct: number | null;
  environment: string | null;
  growDifficulty: string | null;
  odorLevel: string | null;
  cycleDays: number | null;
  flowerDays: number | null;
  yieldGPlant: number | null;
  matureHeightCm: number | null;
}): { smokeLine: string[]; growLine: string[] } {
  const { flavors, effects } = splitLikedTraits(input.likedTraits);
  const smokeLine: string[] = [];
  const growLine: string[] = [];

  if (flavors.length > 0) smokeLine.push(`Flavors: ${flavors.join(', ')}`);
  if (effects.length > 0) smokeLine.push(`Effects: ${effects.join(', ')}`);
  if (input.sativaPerceivedPct !== null) {
    smokeLine.push(formatBalance(input.sativaPerceivedPct));
  }

  if (input.environment) growLine.push(titleCase(input.environment));
  if (input.growDifficulty) {
    growLine.push(`${titleCase(input.growDifficulty)} grow`);
  }
  const durationDays = input.cycleDays ?? input.flowerDays;
  if (durationDays !== null) {
    growLine.push(`${Math.round((durationDays / 7) * 10) / 10} wks`);
  }
  if (input.yieldGPlant !== null) {
    growLine.push(`${Math.round(input.yieldGPlant)} g/plant`);
  }
  if (input.matureHeightCm !== null) {
    growLine.push(`${Math.round(input.matureHeightCm)} cm`);
  }
  const odor = formatOdor(input.odorLevel);
  if (odor) growLine.push(odor);

  return { smokeLine, growLine };
}

function durationDaysFor(
  seedType: string | null,
  cycleDays: number | null,
  flowerDays: number | null
): number | null {
  return seedType === 'Autoflower' ? cycleDays : flowerDays;
}

function reviewMedia(review: PublicReview): GalleryMediaItem[] {
  const authorHandle = review.handle.replace(/^@/, '');
  const createdAtLabel = formatDisplayDate(review.createdAt);

  return review.media.map((item) => ({
    id: item.id,
    type: item.type,
    url: item.url,
    posterUrl: item.posterUrl,
    caption: item.caption,
    stage: formatMediaStage(item.stage),
    durationSeconds: item.durationSeconds,
    durationLabel: formatDurationLabel(item.durationSeconds),
    authorHandle,
    createdAtLabel,
  }));
}

function PendingReviewCard({
  handle,
  own,
  seedType,
}: {
  handle: string;
  own: OwnReview;
  seedType: string | null;
}) {
  const durationDays =
    own.durationWeeks === null ? null : Math.round(own.durationWeeks * 7);
  const { smokeLine, growLine } = structuredLines({
    likedTraits: own.likedTraits,
    sativaPerceivedPct: own.sativaPerceivedPct,
    environment: own.environment,
    growDifficulty: own.growDifficulty,
    odorLevel: own.odorLevel,
    cycleDays: seedType === 'Autoflower' ? durationDays : null,
    flowerDays: seedType === 'Autoflower' ? null : durationDays,
    yieldGPlant: own.yieldGPlant,
    matureHeightCm: own.matureHeightCm,
  });

  return (
    <div className="flex flex-col gap-2.5 bg-ink-950 px-5 py-4">
      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
        <ClockIcon className="h-3.5 w-3.5 shrink-0" />
        <span>Pending review · Visible only to you</span>
      </div>
      <p className="text-xs leading-relaxed text-mist-500">
        Your feedback and grow measurements are queued for automated quality
        screening before going live and updating strain averages.
      </p>
      <div className="flex flex-wrap items-center gap-2 text-xs text-mist-400">
        <span className="font-medium text-mist-50">{handleLabel(handle)}</span>
        {own.rating !== null && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-leaf-300">
              <StarIcon className="h-3 w-3 text-amber-400" />
              {own.rating.toFixed(1)}
            </span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span>{formatDisplayDate(own.createdAt)}</span>
      </div>
      {own.body && (
        <p className="whitespace-pre-line text-sm leading-relaxed text-mist-300">
          {own.body}
        </p>
      )}
      {(smokeLine.length > 0 || growLine.length > 0) && (
        <div className="flex flex-col gap-1 text-xs text-mist-500">
          {smokeLine.length > 0 && <p>{smokeLine.join(' · ')}</p>}
          {growLine.length > 0 && <p>{growLine.join(' · ')}</p>}
        </div>
      )}
      {own.media.length > 0 && (
        <ReviewMediaStrip
          items={own.media.map((item) => ({
            id: item.id,
            type: item.type,
            url: item.url,
            posterUrl: null,
            caption: item.caption,
            stage: formatMediaStage(item.stage),
            durationSeconds: item.durationSeconds,
            durationLabel: formatDurationLabel(item.durationSeconds),
            authorHandle: handle.replace(/^@/, ''),
            createdAtLabel: formatDisplayDate(own.createdAt),
          }))}
        />
      )}
    </div>
  );
}

export async function ReviewsSection({
  strainId,
  strainName,
  breederSlug,
  strainSlug,
  reviews,
  reviewCount,
  seedType,
}: Props) {
  const user = await getAuthUser();
  const own = user ? await getOwnReview(user, strainId) : null;
  const reviewPath = strainReviewPath(breederSlug, strainSlug);
  const writeHref = user ? reviewPath : authPath('register', reviewPath);

  return (
    <section
      id="reviews"
      aria-label="Community reviews"
      className="scroll-mt-8 overflow-hidden rounded-xl border border-white/[0.08] bg-ink-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold text-mist-50">
            Reviews
          </h2>
          <p className="mt-0.5 text-xs text-mist-500">
            <span className="tabular-nums">
              {reviewCount === 0
                ? 'None yet. Be the first to share your experience.'
                : `${reviewCount} verified member ${
                    reviewCount === 1 ? 'review' : 'reviews'
                  }`}
            </span>
          </p>
        </div>

        <Link
          href={writeHref}
          className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-leaf-400 px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300"
        >
          <PenIcon className="h-3.5 w-3.5" />
          <span>Write a review</span>
        </Link>
      </div>

      {user && own?.status === 'pending' && (
        <div className="border-b border-white/[0.07]">
          <PendingReviewCard handle={user.handle} own={own} seedType={seedType} />
        </div>
      )}

      {user && own?.status === 'rejected' && (
        <div className="border-b border-white/[0.07] bg-ink-950 px-5 py-4">
          <p className="text-sm font-medium text-amber-200">
            Your review of {strainName} was not accepted.
          </p>
          {own.rejectionReason && (
            <p className="mt-1 text-xs text-amber-200/80">
              {own.rejectionReason}
            </p>
          )}
          <Link
            href={reviewPath}
            className="mt-2 inline-block text-xs font-medium text-leaf-300 hover:underline"
          >
            Edit and resubmit your review →
          </Link>
        </div>
      )}

      {reviews.length > 0 && (
        <ul className="divide-y divide-white/[0.06]">
          {reviews.map((review) => {
            const media = reviewMedia(review);
            const handle = handleLabel(review.handle);
            const dateLabel = formatDisplayDate(review.createdAt);
            const durationDays = durationDaysFor(
              seedType,
              review.cycleDays,
              review.flowerDays
            );
            const { smokeLine, growLine } = structuredLines({
              likedTraits: review.likedTraits,
              sativaPerceivedPct: review.sativaPerceivedPct,
              environment: review.environment,
              growDifficulty: review.growDifficulty,
              odorLevel: review.odorLevel,
              cycleDays: seedType === 'Autoflower' ? durationDays : null,
              flowerDays: seedType === 'Autoflower' ? null : durationDays,
              yieldGPlant: review.yieldGPlant,
              matureHeightCm: review.matureHeightCm,
            });

            return (
              <li key={review.id} className="flex flex-col gap-3 px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="text-xs text-mist-500">
                    <span className="text-sm font-semibold text-mist-50">
                      {handle}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>Verified member</span>
                    {dateLabel && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>{dateLabel}</span>
                      </>
                    )}
                  </div>

                  {review.rating !== null && (
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-semibold tabular-nums text-leaf-300">
                      <StarIcon className="h-3.5 w-3.5 -translate-y-[0.5px] text-amber-400" />
                      {review.rating.toFixed(1)}/5
                    </span>
                  )}
                </div>

                {review.body && (
                  <p className="max-w-3xl whitespace-pre-line text-sm leading-relaxed text-mist-300">
                    {review.body}
                  </p>
                )}

                {(smokeLine.length > 0 || growLine.length > 0) && (
                  <div className="flex flex-col gap-1 text-xs text-mist-500">
                    {smokeLine.length > 0 && <p>{smokeLine.join(' · ')}</p>}
                    {growLine.length > 0 && <p>{growLine.join(' · ')}</p>}
                  </div>
                )}

                <ReviewMediaStrip items={media} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
