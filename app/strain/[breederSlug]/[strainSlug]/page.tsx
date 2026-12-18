import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { query } from '@/lib/db';
import {
  getCachedSimilarStrains,
  getCachedStrain,
  getCachedStrainTraits,
} from '@/lib/catalog-cache';
import { StrainViewTracker } from '@/components/strain-view-tracker';
import {
  getApprovedReviewCount,
  getApprovedReviews,
} from '@/lib/reviews-read';
import {
  formatDisplayDate,
  formatDurationLabel,
  formatMeasure,
  formatMediaStage,
  getBalanceLabel,
  getOdorSummary,
} from '@/lib/strain-display';
import type { SimilarStrainNote } from '@/lib/strain-similar';
import { strainPath } from '@/lib/strain-url';
import { BackButton } from './back-button';
import { ContributionLink } from './contribution-link';
import { MediaGallery, type GalleryMediaItem } from './media-gallery';
import { ReviewsSection } from './reviews-section';
import { StrainCharts } from './strain-charts';

export async function generateStaticParams() {
  const rows = await query<{ breeder_slug: string; strain_slug: string }>(
    `select b.slug as breeder_slug, s.slug as strain_slug
       from strains s
       join breeders b on b.id = s.breeder_id`
  );
  return rows.map((row) => ({
    breederSlug: row.breeder_slug,
    strainSlug: row.strain_slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ breederSlug: string; strainSlug: string }>;
}) {
  const { breederSlug, strainSlug } = await params;
  const strain = await getCachedStrain(breederSlug, strainSlug);

  if (!strain) return { title: 'Strain not found' };

  return {
    title: strain.name,
    description: strain.shortNote ?? `${strain.name} by ${strain.breeder}`,
  };
}

function StrainSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-hidden="true">
      <div className="h-4 w-24 rounded bg-white/10" />
      <div className="h-44 rounded-xl bg-white/5" />
      <div className="h-16 rounded-xl bg-white/5" />
      <div className="grid grid-cols-2 gap-4">
        <div className="h-64 rounded-xl bg-white/5" />
        <div className="h-64 rounded-xl bg-white/5" />
      </div>
    </div>
  );
}

function PlusIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function ArrowRightIcon({ className = '' }: { className?: string }) {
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
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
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

function noteClass(tone: SimilarStrainNote['tone']): string {
  switch (tone) {
    case 'positive':
      return 'text-leaf-300';
    case 'negative':
      return 'text-rose-300/90';
    case 'neutral':
      return 'text-mist-500';
  }
}

async function StrainContent({
  params,
}: {
  params: Promise<{ breederSlug: string; strainSlug: string }>;
}) {
  const { breederSlug, strainSlug } = await params;
  const strain = await getCachedStrain(breederSlug, strainSlug);

  if (!strain) notFound();

  const [allTraits, similar, reviews, reviewCount] = await Promise.all([
    getCachedStrainTraits(strain.id, 64),
    getCachedSimilarStrains(strain.id, 6),
    getApprovedReviews(strain.id),
    getApprovedReviewCount(strain.id),
  ]);

  const traits: Record<string, number> = {};
  for (const trait of allTraits) {
    traits[trait.traitKey] = trait.weight;
  }

  const traitOptions = allTraits.map((trait) => ({
    traitKey: trait.traitKey,
    label: trait.traitKey.split(':')[1] ?? trait.traitKey,
  }));

  const hasEase =
    strain.easeEasy !== null ||
    strain.easeMedium !== null ||
    strain.easeHard !== null;
  const ease = hasEase
    ? {
        easy: strain.easeEasy ?? 0,
        medium: strain.easeMedium ?? 0,
        hard: strain.easeHard ?? 0,
      }
    : null;

  const galleryMedia: GalleryMediaItem[] = [];
  for (const review of reviews) {
    const authorHandle = review.handle.replace(/^@/, '');
    const createdAtLabel = formatDisplayDate(review.createdAt);
    for (const media of review.media) {
      galleryMedia.push({
        id: media.id,
        type: media.type,
        url: media.url,
        posterUrl: media.posterUrl,
        caption: media.caption,
        stage: formatMediaStage(media.stage),
        durationSeconds: media.durationSeconds,
        durationLabel: formatDurationLabel(media.durationSeconds),
        authorHandle,
        createdAtLabel,
      });
    }
  }

  const balanceLabel = getBalanceLabel({
    sativaRatio: strain.sativaRatio,
  });
  const odorSummary = getOdorSummary(strain.odorLevel);
  const durationLabel =
    strain.seedType === 'Autoflower' ? 'Seed to Harvest' : 'Flowering Time';

  return (
    <>
      <StrainViewTracker strainId={strain.id} source="strain_page" />

      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <BackButton />

          <header className="rounded-xl border border-white/[0.08] bg-ink-900 p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-semibold tracking-tight text-mist-50 sm:text-3xl">
                  {strain.name}
                </h1>
                <p className="mt-1 text-sm text-mist-400">
                  <span>{strain.breeder}</span>
                  {strain.seedType && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>{strain.seedType}</span>
                    </>
                  )}
                  {balanceLabel && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>{balanceLabel}</span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
                {strain.rating !== null && (
                  <>
                    <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-leaf-300">
                      <StarIcon className="h-3.5 w-3.5 shrink-0 -translate-y-[0.5px] text-amber-400" />
                      {strain.rating.toFixed(1)}/5
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-xs text-mist-600"
                    >
                      ·
                    </span>
                  </>
                )}
                {reviewCount > 0 && (
                  <>
                    <span className="text-xs text-mist-500">
                      {reviewCount}{' '}
                      {reviewCount === 1 ? 'review' : 'reviews'}
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-xs text-mist-600"
                    >
                      ·
                    </span>
                  </>
                )}
                <ContributionLink
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded text-xs font-medium text-leaf-300 transition-colors hover:text-leaf-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400"
                >
                  <PenIcon className="h-3 w-3" />
                  <span>Rate &amp; review</span>
                </ContributionLink>
              </div>
            </div>

            {strain.shortNote && (
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-mist-300">
                {strain.shortNote}
              </p>
            )}

            <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-white/[0.07] pt-4 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-mist-500">{durationLabel}</dt>
                <dd className="mt-0.5 block font-mono text-sm font-semibold tabular-nums text-mist-50">
                  {formatMeasure(strain.durationWeeks, ' wks')}
                </dd>
              </div>
              <div>
                <dt className="text-mist-500">Yield Per Plant</dt>
                <dd className="mt-0.5 block font-mono text-sm font-semibold tabular-nums text-mist-50">
                  {formatMeasure(strain.yieldOutdoorGPlant, ' g/plant')}
                </dd>
              </div>
              <div>
                <dt className="text-mist-500">Typical Height</dt>
                <dd className="mt-0.5 block font-mono text-sm font-semibold tabular-nums text-mist-50">
                  {formatMeasure(strain.heightCm, ' cm')}
                </dd>
              </div>
              <div>
                <dt className="text-mist-500">Grow-Room Odor</dt>
                <dd
                  className={`mt-0.5 block text-sm font-semibold ${
                    odorSummary?.textClass ?? 'text-mist-400'
                  }`}
                >
                  {odorSummary?.label ?? '—'}
                </dd>
              </div>
            </dl>
          </header>
        </div>

        <MediaGallery
          items={galleryMedia}
          addMediaLink={
            <ContributionLink className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-ink-800 px-3.5 py-2 text-xs font-medium text-mist-50 transition-colors hover:bg-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400">
              <PlusIcon className="h-3.5 w-3.5 text-leaf-300" />
              <span>Add photo or video</span>
            </ContributionLink>
          }
        />

        <StrainCharts
          strainName={strain.name}
          seedType={strain.seedType}
          sativaRatio={strain.sativaRatio}
          odorLevel={strain.odorLevel}
          durationWeeks={strain.durationWeeks}
          heightCm={strain.heightCm}
          yieldGPlant={strain.yieldOutdoorGPlant}
          ease={ease}
          traits={traits}
          growDataLink={
            <ContributionLink className="whitespace-nowrap rounded text-xs font-medium text-leaf-300 transition-colors hover:text-leaf-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400">
              Share your grow data
            </ContributionLink>
          }
        />

        <Suspense
          fallback={
            <div className="h-56 animate-pulse rounded-xl bg-white/5" />
          }
        >
          <ReviewsSection
            strainId={strain.id}
            strainName={strain.name}
            breederSlug={breederSlug}
            strainSlug={strainSlug}
            reviews={reviews}
            reviewCount={reviewCount}
            traits={traitOptions}
          />
        </Suspense>

        <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-ink-900">
          <div className="border-b border-white/[0.07] px-5 py-4">
            <h2 className="font-display text-lg font-semibold text-mist-50">
              Strains Similar to {strain.name}
            </h2>
          </div>

          {similar.length > 0 ? (
            <ul className="divide-y divide-white/[0.06]">
              {similar.map((candidate) => (
                <li key={candidate.id}>
                  <Link
                    href={strainPath(candidate.breederSlug, candidate.slug)}
                    className="flex flex-col justify-between gap-2.5 rounded px-5 py-3.5 transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-mist-50">
                        {candidate.name}
                      </span>
                      <p className="mt-0.5 text-xs text-mist-500">
                        {candidate.breeder}
                        {candidate.seedType && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{candidate.seedType}</span>
                          </>
                        )}
                        {candidate.rating !== null && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">
                              {candidate.rating.toFixed(1)}/5
                            </span>
                          </>
                        )}
                      </p>

                      {candidate.notes.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          {candidate.notes.map((note, index) => (
                            <span
                              key={`${candidate.id}-${note.label}-${index}`}
                              className="inline-flex items-center gap-2"
                            >
                              {index > 0 && (
                                <span
                                  aria-hidden="true"
                                  className="select-none text-mist-600"
                                >
                                  ·
                                </span>
                              )}
                              <span
                                className={`font-medium ${noteClass(note.tone)}`}
                              >
                                {note.label}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-baseline justify-between gap-1 sm:flex-col sm:items-end sm:justify-center">
                      <span className="font-mono text-sm font-semibold tabular-nums text-leaf-300">
                        {candidate.matchPercent}% match
                      </span>
                      <span className="text-xs text-mist-600">
                        View profile
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-4 text-xs text-mist-500">
              No similar strains in the catalog yet.
            </p>
          )}

          <div className="flex flex-col gap-3 border-t border-white/[0.07] bg-ink-950/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-mist-400 sm:text-sm">
              Want to explore more strains by specific flavors, effects, or grow
              traits?
            </p>
            <Link
              href="/finder"
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-leaf-400 px-4 py-2.5 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300"
            >
              <span>Explore More</span>
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}

export default function StrainPage({
  params,
}: {
  params: Promise<{ breederSlug: string; strainSlug: string }>;
}) {
  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10 sm:py-12">
      <Suspense fallback={<StrainSkeleton />}>
        <StrainContent params={params} />
      </Suspense>
    </main>
  );
}
