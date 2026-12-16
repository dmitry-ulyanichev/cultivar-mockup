import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { query } from '@/lib/db';
import { getCachedStrain, getCachedStrainTraits } from '@/lib/catalog-cache';
import { StrainViewTracker } from '@/components/strain-view-tracker';
import { getAuthUser } from '@/lib/auth';
import { getOwnReview, getReviewDraft } from '@/lib/reviews';
import { getApprovedReviews } from '@/lib/reviews-read';
import { ReviewForm } from './review-form';

export async function generateStaticParams() {
  const rows = await query<{ legacy_id: string }>(
    'select legacy_id from strains where legacy_id is not null'
  );
  return rows.map((row) => ({ legacyId: row.legacy_id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ legacyId: string }>;
}) {
  const { legacyId } = await params;
  const strain = await getCachedStrain(legacyId);

  if (!strain) return { title: 'Strain not found' };

  return {
    title: strain.name,
    description: strain.shortNote ?? `${strain.name} by ${strain.breeder}`,
  };
}

const formatMeasure = (value: number | null, suffix: string) =>
  value === null ? '—' : `${Math.round(value * 10) / 10}${suffix}`;

function StrainSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-hidden="true">
      <div className="h-4 w-24 rounded bg-white/10" />
      <div className="h-10 w-2/3 rounded bg-white/10" />
      <div className="h-4 w-1/2 rounded bg-white/5" />
      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-16 rounded-lg bg-white/5" />
        ))}
      </div>
    </div>
  );
}

/**
 * Reads the URL `params` and renders the strain.
 *
 * This is a separate component so the read happens inside Suspense, which is
 * what keeps the route's App Shell reusable across strain links. The page
 * itself never awaits `params`.
 */
/**
 * Reviews section.
 *
 * Split out so the auth cookie and the per-user draft are read inside Suspendable
 * territory, keeping the strain's static shell cacheable. The approved-review
 * list is public and cached; the form depends on who is signed in.
 */
async function ReviewsSection({
  strainId,
  strainName,
  legacyId,
}: {
  strainId: string;
  strainName: string;
  legacyId: string;
}) {
  const [user, reviews, traits] = await Promise.all([
    getAuthUser(),
    getApprovedReviews(strainId),
    getCachedStrainTraits(strainId, 24),
  ]);

  const draft = user ? await getReviewDraft(user, strainId) : null;
  const own = user ? await getOwnReview(user, strainId) : null;

  const traitOptions = traits.map((trait) => ({
    traitKey: trait.traitKey,
    label: trait.traitKey.split(':')[1] ?? trait.traitKey,
  }));

  return (
    <section className="mt-14" id="reviews">
      <h2 className="text-xs font-medium uppercase tracking-wider text-mist-500">
        Community reviews
      </h2>

      {reviews.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-white/15 p-6 text-sm text-mist-500">
          No approved reviews yet. Yours could be the first.
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {reviews.map((review) => (
            <li
              key={review.id}
              className="rounded-xl border border-white/10 bg-ink-900 p-5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-mist-200">
                  {review.handle}
                </span>
                {review.rating !== null && (
                  <span className="font-mono text-xs text-leaf-300">
                    {review.rating.toFixed(1)} / 5
                  </span>
                )}
              </div>
              {review.sativaPerceivedPct !== null && (
                <p className="mt-1 font-mono text-[11px] text-mist-600">
                  {review.sativaPerceivedPct}% sativa
                </p>
              )}
              {review.body && (
                <p className="mt-3 whitespace-pre-line text-sm text-mist-300">
                  {review.body}
                </p>
              )}
              {review.likedTraits.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {review.likedTraits.map((key) => (
                    <li
                      key={key}
                      className="rounded border border-leaf-400/25 bg-leaf-400/10 px-2 py-0.5 text-[11px] text-leaf-300"
                    >
                      {key.split(':')[1] ?? key}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-10">
        <h3 className="text-xs font-medium uppercase tracking-wider text-mist-500">
          Write a review
        </h3>

        {user ? (
          <div className="mt-3">
            {own && own.status !== 'rejected' ? (
              <div className="rounded-xl border border-white/10 bg-ink-900 p-6 text-sm text-mist-300">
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
                  legacyId={legacyId}
                  strainName={strainName}
                  traits={traitOptions}
                  draft={draft}
                  ownReview={own}
                />
              </>
            )}
          </div>
        ) : (
          <div className="mt-3 rounded-xl border border-white/10 bg-ink-900 p-6">
            <p className="text-sm text-mist-400">
              Reviews, likes, and replies need an account.
            </p>
            <div className="mt-3 flex items-center gap-3 text-sm">
              <Link
                href="/auth/register"
                className="rounded-lg bg-leaf-400 px-4 py-2 font-semibold text-ink-950 hover:bg-leaf-300"
              >
                Create an account
              </Link>
              <Link href="/auth/login" className="text-mist-400 hover:text-mist-100">
                Sign in
              </Link>
            </div>
            <p className="mt-3 text-xs text-mist-600">
              Your finder answers are kept and will prefill the form.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

async function StrainContent({
  params,
}: {
  params: Promise<{ legacyId: string }>;
}) {
  const { legacyId } = await params;
  const strain = await getCachedStrain(legacyId);

  if (!strain) notFound();

  const allTraits = await getCachedStrainTraits(strain.id, 16);

  const flavors = allTraits
    .filter((trait) => trait.traitKey.startsWith('flavor:'))
    .slice(0, 8);
  const effects = allTraits
    .filter((trait) => trait.traitKey.startsWith('effect:'))
    .slice(0, 8);

  const facts = [
    { label: 'Seed type', value: strain.seedType ?? '—' },
    { label: 'Genetics', value: strain.geneticsType ?? '—' },
    {
      label: 'Sativa ratio',
      value: strain.sativaRatio === null ? '—' : `${strain.sativaRatio}%`,
    },
    { label: 'Odor', value: strain.odorLevel ?? '—' },
    { label: 'Cycle', value: formatMeasure(strain.durationWeeks, ' weeks') },
    { label: 'Height', value: formatMeasure(strain.heightCm, ' cm') },
    { label: 'Indoor yield', value: formatMeasure(strain.yieldIndoorGm2, ' g/m²') },
    {
      label: 'Outdoor yield',
      value: formatMeasure(strain.yieldOutdoorGPlant, ' g/plant'),
    },
    {
      label: 'Ease',
      value:
        strain.easeEasy === null ? '—' : `${Math.round(strain.easeEasy)}% easy`,
    },
  ];

  return (
    <>
      <StrainViewTracker strainId={strain.id} source="strain_page" />

      <header>
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-leaf-400">
          {strain.breeder} ({strain.breederCode})
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">
          {strain.name}
        </h1>
        {strain.shortNote && (
          <p className="mt-3 max-w-2xl text-mist-400">{strain.shortNote}</p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-mist-500">
          {strain.rating !== null && (
            <span className="font-mono tabular-nums text-leaf-300">
              {strain.rating.toFixed(1)} / 5
            </span>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {strain.popularityViews.toLocaleString()} views
          </span>
        </div>
      </header>

      <section className="mt-10">
        <h2 className="text-xs font-medium uppercase tracking-wider text-mist-500">
          Growing
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {facts.map((fact) => (
            <div
              key={fact.label}
              className="rounded-lg border border-white/10 bg-ink-900 p-3"
            >
              <dt className="text-xs text-mist-600">{fact.label}</dt>
              <dd className="mt-1 font-mono text-sm tabular-nums text-mist-200">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {flavors.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xs font-medium uppercase tracking-wider text-mist-500">
            Flavor
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {flavors.map((trait) => (
              <li
                key={trait.traitKey}
                className="rounded-full border border-white/10 bg-ink-900 px-3 py-1 text-sm text-mist-300"
              >
                {trait.traitKey.replace('flavor:', '')}
              </li>
            ))}
          </ul>
        </section>
      )}

      {effects.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xs font-medium uppercase tracking-wider text-mist-500">
            Effects
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {effects.map((trait) => (
              <li
                key={trait.traitKey}
                className="rounded-full border border-white/10 bg-ink-900 px-3 py-1 text-sm text-mist-300"
              >
                {trait.traitKey.replace('effect:', '')}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Suspense
        fallback={
          <div className="mt-14 h-48 animate-pulse rounded-xl bg-white/5" />
        }
      >
        <ReviewsSection
          strainId={strain.id}
          strainName={strain.name}
          legacyId={legacyId}
        />
      </Suspense>
    </>
  );
}

export default function StrainPage({
  params,
}: {
  params: Promise<{ legacyId: string }>;
}) {
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-16">
      <nav className="mb-8 text-sm">
        <Link href="/finder" className="text-mist-500 hover:text-mist-200">
          ← Back to the finder
        </Link>
      </nav>

      <Suspense fallback={<StrainSkeleton />}>
        <StrainContent params={params} />
      </Suspense>
    </main>
  );
}
