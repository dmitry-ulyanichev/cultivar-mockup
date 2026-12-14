import Link from 'next/link';
import { FINDER_OPTIONS, runFinder } from '@/lib/finder';
import { getStrainsByIds } from '@/lib/catalog';
import type { Criterion, TraitType } from '@/lib/finder';

function criteriaLabel(type: TraitType, values: string[]): string {
  const spec = FINDER_OPTIONS[type];
  return values
    .map(
      (value) =>
        spec.values.find((option) => option.value === value)?.label ?? value
    )
    .join(', ');
}

export async function FinderResults({ criteria }: { criteria: Criterion[] }) {
  if (criteria.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/15 p-8 text-sm text-mist-500">
        Pick a trait to see matches. Results appear here.
      </div>
    );
  }

  const matches = await runFinder(criteria);

  if (matches.length === 0) {
    return (
      <div className="rounded-xl border border-white/10 bg-ink-900 p-8 text-sm text-mist-400">
        No strains match every selected trait. Try removing one.
      </div>
    );
  }

  const strains = await getStrainsByIds(matches.map((match) => match.strainId));
  const byId = new Map(strains.map((strain) => [strain.id, strain]));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-mist-500">
        <span className="font-mono tabular-nums">{matches.length} matches</span>
        <span aria-hidden="true">·</span>
        {criteria.map((criterion) => (
          <span
            key={criterion.type}
            className="rounded-full border border-white/10 bg-ink-900 px-2.5 py-1"
          >
            {criteriaLabel(criterion.type, criterion.values)}
          </span>
        ))}
      </div>

      <ol className="flex flex-col gap-3">
        {matches.slice(0, 20).map((match) => {
          const strain = byId.get(match.strainId);
          if (!strain) return null;

          return (
            <li
              key={match.strainId}
              className="rounded-xl border border-white/10 bg-ink-900 p-5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-semibold">
                    <Link
                      href={`/strain/${strain.legacyId}`}
                      className="hover:text-leaf-300"
                    >
                      {strain.name}
                    </Link>
                  </h2>
                  <p className="text-xs text-mist-500">
                    {strain.breeder}
                    {strain.seedType ? ` · ${strain.seedType}` : ''}
                    {strain.geneticsType ? ` · ${strain.geneticsType}` : ''}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono text-xl font-semibold tabular-nums text-leaf-300">
                    {match.matchPercent}%
                  </span>
                  <p className="text-[10px] uppercase tracking-wider text-mist-600">
                    match
                  </p>
                </div>
              </div>

              <ul className="mt-3 flex flex-wrap gap-1.5">
                {Object.entries(match.traitScores).map(([trait, score]) => (
                  <li
                    key={trait}
                    className="rounded border border-white/10 px-2 py-0.5 font-mono text-[10px] text-mist-400"
                  >
                    {trait}{' '}
                    <span className="text-mist-600">
                      {Math.round((score ?? 0) * 100)}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </>
  );
}
