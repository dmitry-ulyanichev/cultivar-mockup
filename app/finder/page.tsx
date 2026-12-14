import { Suspense } from 'react';
import { parseCriteria } from '@/lib/finder/options';
import { getFinderCandidates } from '@/lib/finder/candidates';
import { ConversationalFinder } from './conversational-finder';

/**
 * The finder.
 *
 * Criteria and the reference strain live in the URL so a result set stays
 * shareable, but ranking happens on the client so the conversational UI can
 * re-rank on every pill tap. The server ships the catalog and reads the initial
 * state; it is not consulted for scoring.
 *
 * With Cache Components enabled, `searchParams` is request-time data and must be
 * read inside Suspense. The heading is part of the static shell.
 */

type SearchParams = Record<string, string | string[] | undefined>;

export const metadata = {
  title: 'Seed finder',
};

function WorkspaceSkeleton() {
  return (
    <div className="grid gap-10 lg:grid-cols-[24rem_1fr]">
      <div className="h-96 animate-pulse rounded-xl border border-white/10 bg-ink-900" />
      <div className="flex flex-col gap-3">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className="h-28 animate-pulse rounded-xl border border-white/10 bg-ink-900"
          />
        ))}
      </div>
    </div>
  );
}

async function FinderWorkspace({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const criteria = parseCriteria(params);

  const referenceParam = params.ref;
  const referenceId =
    typeof referenceParam === 'string' && referenceParam.length > 0
      ? referenceParam
      : null;

  const candidates = await getFinderCandidates();

  return (
    <ConversationalFinder
      candidates={candidates}
      initialCriteria={criteria}
      initialReferenceId={referenceId}
    />
  );
}

export default function FinderPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-16">
      <header className="max-w-2xl">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-leaf-400">
          Seed finder
        </p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight">
          Tell us what matters
        </h1>
        <p className="mt-3 text-mist-400">
          Name a strain you already know, or skip straight to the traits. Results
          follow your choices exactly; nothing is reordered behind your back.
        </p>
      </header>

      <div className="mt-10">
        <Suspense fallback={<WorkspaceSkeleton />}>
          <FinderWorkspace searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
