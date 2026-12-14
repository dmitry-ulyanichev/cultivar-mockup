import { Suspense } from 'react';
import { FinderForm } from './finder-form';
import { FinderResults } from './finder-results';
import { parseCriteria } from '@/lib/finder/options';

/**
 * The finder.
 *
 * Criteria live in the URL, which makes every result set shareable and
 * bookmarkable. Ranking happens on the server from those criteria; the client
 * never computes a match.
 *
 * With Cache Components enabled, `searchParams` is request-time data and must
 * be read inside Suspense. The heading is part of the static shell; the form
 * and results stream in together so the selected pills match the results.
 */

type SearchParams = Record<string, string | string[] | undefined>;

export const metadata = {
  title: 'Seed finder',
};

function WorkspaceSkeleton() {
  return (
    <div className="grid gap-10 lg:grid-cols-[22rem_1fr]">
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

  return (
    <div className="grid gap-10 lg:grid-cols-[22rem_1fr]">
      <FinderForm criteria={criteria} />
      <section aria-live="polite" className="min-w-0">
        <FinderResults criteria={criteria} />
      </section>
    </div>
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
          Choose any combination of traits. Results follow your choices exactly;
          nothing is reordered behind your back.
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
