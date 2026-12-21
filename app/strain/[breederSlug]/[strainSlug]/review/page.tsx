import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { getCachedStrain } from '@/lib/catalog-cache';
import { getAuthUser } from '@/lib/auth';
import { authPath } from '@/lib/auth-next';
import { getOwnReview, getReviewDraft } from '@/lib/reviews';
import { strainReviewPath, type ReviewFocus } from '@/lib/strain-url';
import { ReviewComposer } from './review-composer';

/**
 * Leave-a-review page for one strain, ported from the mockup's dedicated
 * StrainReviewView. Guests are routed through the auth page with this exact
 * review URL as the return destination.
 */

function parseFocus(value: string | string[] | undefined): ReviewFocus | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'media' || raw === 'data' || raw === 'rating' ? raw : undefined;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ breederSlug: string; strainSlug: string }>;
}) {
  const { breederSlug, strainSlug } = await params;
  const strain = await getCachedStrain(breederSlug, strainSlug);
  return {
    title: strain ? `Review ${strain.name}` : 'Review a strain',
  };
}

function ReviewSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[740px] animate-pulse space-y-4" aria-hidden="true">
      <div className="h-4 w-28 rounded bg-white/10" />
      <div className="h-10 w-64 rounded bg-white/10" />
      <div className="h-64 rounded-xl bg-white/5" />
      <div className="h-72 rounded-xl bg-white/5" />
    </div>
  );
}

async function ReviewContent({
  params,
  searchParams,
}: {
  params: Promise<{ breederSlug: string; strainSlug: string }>;
  searchParams: Promise<{ focus?: string | string[] | undefined }>;
}) {
  const { breederSlug, strainSlug } = await params;
  const query = await searchParams;
  const focusSection = parseFocus(query.focus);

  const strain = await getCachedStrain(breederSlug, strainSlug);
  if (!strain) notFound();

  const reviewPath = strainReviewPath(breederSlug, strainSlug, focusSection);
  const user = await getAuthUser();
  if (!user) redirect(authPath('register', reviewPath));

  const [draft, ownReview] = await Promise.all([
    getReviewDraft(user, strain.id),
    getOwnReview(user, strain.id),
  ]);

  return (
    <ReviewComposer
      breederSlug={breederSlug}
      strainSlug={strainSlug}
      strainName={strain.name}
      breederName={strain.breeder}
      seedType={strain.seedType}
      focusSection={focusSection}
      draft={draft}
      ownReview={ownReview}
    />
  );
}

export default function StrainReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ breederSlug: string; strainSlug: string }>;
  searchParams: Promise<{ focus?: string | string[] | undefined }>;
}) {
  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10 sm:py-12">
      <Suspense fallback={<ReviewSkeleton />}>
        <ReviewContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
