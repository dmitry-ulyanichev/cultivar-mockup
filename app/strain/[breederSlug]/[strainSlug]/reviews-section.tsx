import Link from 'next/link';
import { getAuthUser } from '@/lib/auth';
import { getOwnReview, getReviewDraft } from '@/lib/reviews';
import type { PublicReview } from '@/lib/reviews-read';
import {
  formatDisplayDate,
  formatDurationLabel,
  formatMediaStage,
} from '@/lib/strain-display';
import { ReviewMediaStrip, type GalleryMediaItem } from './media-gallery';
import { ReviewForm } from './review-form';

/**
 * Reviews section.
 *
 * Split out so the auth cookie and the per-user draft are read inside Suspense
 * territory, keeping the strain's public profile cacheable. Approved reviews
 * are passed in from the page; the form depends on who is signed in.
 */

interface Props {
  strainId: string;
  strainName: string;
  breederSlug: string;
  strainSlug: string;
  reviews: PublicReview[];
  reviewCount: number;
  traits: { traitKey: string; label: string }[];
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

function handleLabel(handle: string): string {
  return handle.startsWith('@') ? handle : `@${handle}`;
}

function traitLabel(key: string): string {
  const label = key.split(':')[1] ?? key;
  return label.replace(/-/g, ' ');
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

export async function ReviewsSection({
  strainId,
  strainName,
  breederSlug,
  strainSlug,
  reviews,
  reviewCount,
  traits,
}: Props) {
  const user = await getAuthUser();

  const draft = user ? await getReviewDraft(user, strainId) : null;
  const own = user ? await getOwnReview(user, strainId) : null;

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

        <a
          href={user ? '#write-review' : '/auth/register'}
          className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-leaf-400 px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300"
        >
          <PenIcon className="h-3.5 w-3.5" />
          <span>Write a review</span>
        </a>
      </div>

      {reviews.length > 0 && (
        <ul className="divide-y divide-white/[0.06]">
          {reviews.map((review) => {
            const media = reviewMedia(review);
            const handle = handleLabel(review.handle);
            const dateLabel = formatDisplayDate(review.createdAt);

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

                {(review.sativaPerceivedPct !== null ||
                  review.likedTraits.length > 0) && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-mist-500">
                    {review.sativaPerceivedPct !== null && (
                      <span>
                        Perceived balance:{' '}
                        <span className="font-mono tabular-nums text-mist-300">
                          {review.sativaPerceivedPct}% sativa
                        </span>
                      </span>
                    )}

                    {review.likedTraits.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5">
                        {review.likedTraits.map((key) => (
                          <li
                            key={key}
                            className="rounded-full border border-leaf-400/25 bg-leaf-400/10 px-2 py-0.5 text-[11px] capitalize text-leaf-300"
                          >
                            {traitLabel(key)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <ReviewMediaStrip items={media} />
              </li>
            );
          })}
        </ul>
      )}

      {user && (
        <div
          id="write-review"
          className="scroll-mt-24 border-t border-white/[0.07] px-5 py-5"
        >
          <h3 className="text-xs font-medium uppercase tracking-wider text-mist-500">
            Write a review
          </h3>

          <div className="mt-3">
            {own && own.status !== 'rejected' ? (
              <div className="rounded-xl border border-white/10 bg-ink-950 p-5 text-sm text-mist-300">
                <p>
                  {own.status === 'approved'
                    ? 'Your review is published.'
                    : own.status === 'pending'
                      ? 'Your review is awaiting approval.'
                      : 'Your review is not currently visible.'}
                </p>
                <Link
                  href="/account"
                  className="mt-2 inline-block text-xs text-leaf-300 hover:underline"
                >
                  Manage it on your account page →
                </Link>
              </div>
            ) : (
              <>
                {own?.status === 'rejected' && (
                  <div className="mb-4 rounded-xl border border-amber-300/30 bg-amber-300/5 p-4 text-sm text-amber-200">
                    <p className="font-medium">This review was not accepted.</p>
                    {own.rejectionReason && (
                      <p className="mt-1 text-amber-200/80">
                        {own.rejectionReason}
                      </p>
                    )}
                    <p className="mt-2 text-xs text-amber-200/70">
                      Your text is still below — edit it and submit again.
                    </p>
                  </div>
                )}
                <ReviewForm
                  breederSlug={breederSlug}
                  strainSlug={strainSlug}
                  strainName={strainName}
                  traits={traits}
                  draft={draft}
                  ownReview={own}
                />
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
