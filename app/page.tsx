import Link from 'next/link';
import { cacheLife, cacheTag } from 'next/cache';
import { getPopularStrains } from '@/lib/catalog';
import { StrainViewTracker } from '@/components/strain-view-tracker';

/**
 * Home.
 *
 * Per the design decisions, a first visit shows the finder and little else, so
 * the core feature is not lost in noise. Recommendations for returning
 * visitors are a later increment; they require identity and event history that
 * a first-time visitor does not have yet.
 *
 * The popular list is catalog data that changes rarely, so it is cached.
 */

async function getPopular() {
  'use cache';
  cacheLife('hours');
  cacheTag('catalog');
  return getPopularStrains(8);
}

export default async function HomePage() {
  const strains = await getPopular();

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-16">
      {/* The landing page is a discovery surface; count it as a view of the
          catalog rather than of any single strain. */}
      <StrainViewTracker source="home" />

      <header className="max-w-2xl">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-leaf-400">
          StrainYard
        </p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          Find the strain that fits
        </h1>
        <p className="mt-4 text-mist-400">
          Tell us what you care about — flavour, effects, how it grows — and see
          the strains that match. No account needed.
        </p>
        <Link
          href="/finder"
          className="mt-6 inline-flex rounded-lg bg-leaf-400 px-5 py-2.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-leaf-300"
        >
          Start the seed finder
        </Link>
      </header>

      <section className="mt-16">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-xs font-medium uppercase tracking-wider text-mist-500">
            Popular right now
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-wider text-mist-600">
            community catalog
          </span>
        </div>

        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {strains.map((strain) => (
            <li
              key={strain.id}
              className="rounded-xl border border-white/10 bg-ink-900 p-4"
            >
              <Link
                href={`/strain/${strain.legacyId}`}
                className="font-display text-base font-semibold hover:text-leaf-300"
              >
                {strain.name}
              </Link>
              <p className="mt-1 text-xs text-mist-500">{strain.breeder}</p>
              <p className="mt-3 font-mono text-xs tabular-nums text-mist-400">
                {strain.rating !== null ? `${strain.rating.toFixed(1)}/5` : '—'}
                {strain.durationWeeks !== null ? ` · ${strain.durationWeeks}w` : ''}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
