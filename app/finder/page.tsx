import { Suspense } from 'react';
import { parseCriteria } from '@/lib/finder/options';
import { getFinderReference, runFinder } from '@/lib/finder/query';
import { isUuid } from '@/lib/cookies';
import type { Criterion } from '@/lib/finder/scoring';
import type {
  FinderMatchesResponse,
  FinderStrainSummary,
} from '@/lib/finder/types';
import { ConversationalFinder } from './conversational-finder';
import { ModuleSkeleton } from './module-skeleton';

/**
 * The strain finder.
 *
 * Criteria and the reference strain live in the URL so a result set stays
 * shareable. The server reads that URL and returns the first page of matches;
 * after that the client asks `/api/finder/matches` for each change, so the
 * catalog is never shipped to the browser.
 *
 * With Cache Components enabled, `searchParams` is request-time data and must be
 * read inside Suspense. The module frame itself is drawn by the client
 * component, because its header collapses once the run has input.
 */

type SearchParams = Record<string, string | string[] | undefined>;

export const metadata = {
  title: 'Strain finder',
};

async function loadInitialState(
  params: SearchParams
): Promise<{
  criteria: Criterion[];
  referenceId: string | null;
  reference: FinderStrainSummary | null;
  matches: FinderMatchesResponse;
}> {
  const criteria = parseCriteria(params);
  const referenceParam = params.ref;
  const referenceId =
    typeof referenceParam === 'string' && isUuid(referenceParam)
      ? referenceParam
      : null;

  const [matches, reference] = await Promise.all([
    runFinder(criteria, referenceId, { limit: 5, offset: 0 }),
    referenceId ? getFinderReference(referenceId) : Promise.resolve(null),
  ]);

  return { criteria, referenceId, reference, matches };
}

async function FinderWorkspace({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const { criteria, referenceId, reference, matches } = await loadInitialState(
    params
  );

  return (
    <ConversationalFinder
      initialCriteria={criteria}
      initialReferenceId={referenceId}
      initialReference={reference}
      initialMatches={matches}
    />
  );
}

export default function FinderPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <main className="mx-auto w-full max-w-[1360px] px-6 py-10 sm:py-14">
      <Suspense fallback={<ModuleSkeleton />}>
        <FinderWorkspace searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
