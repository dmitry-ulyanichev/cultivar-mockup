'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FINDER_OPTIONS, buildFinderQuery } from '@/lib/finder/options';
import type { Criterion, TraitType } from '@/lib/finder/scoring';

/**
 * The finder form.
 *
 * Selection is local state while composing. Applying navigates, so the server
 * owns ranking and every result set stays shareable. Applied criteria arrive as
 * props from the server, which avoids reading URL data on the client (that
 * would force this component out of the prerendered shell).
 */

export function FinderForm({ criteria }: { criteria: Criterion[] }) {
  const router = useRouter();

  const [draft, setDraft] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      criteria.map((criterion) => [criterion.type, criterion.values])
    )
  );

  const activeCount = useMemo(
    () => Object.values(draft).filter((values) => values.length > 0).length,
    [draft]
  );

  const toggle = (type: TraitType, value: string, multi: boolean) => {
    setDraft((current) => {
      const selected = current[type] ?? [];

      if (multi) {
        return {
          ...current,
          [type]: selected.includes(value)
            ? selected.filter((item) => item !== value)
            : [...selected, value],
        };
      }

      return {
        ...current,
        [type]: selected.includes(value) ? [] : [value],
      };
    });
  };

  const apply = () => {
    const query = buildFinderQuery(draft);
    router.push(query ? `/finder?${query}` : '/finder');
  };

  const reset = () => {
    setDraft({});
    router.push('/finder');
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      {(Object.keys(FINDER_OPTIONS) as TraitType[]).map((type) => {
        const spec = FINDER_OPTIONS[type];
        const selected = draft[type] ?? [];

        return (
          <fieldset
            key={type}
            className="rounded-xl border border-white/10 bg-ink-900 p-4"
          >
            <legend className="px-1 text-xs font-medium text-mist-400">
              {spec.label}
            </legend>

            <div className="flex flex-wrap gap-1.5">
              {spec.values.map((option) => {
                const isOn = selected.includes(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isOn}
                    onClick={() => toggle(type, option.value, spec.multi)}
                    className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                      isOn
                        ? 'border-leaf-400/60 bg-leaf-400/15 text-leaf-300'
                        : 'border-white/10 text-mist-400 hover:border-white/25 hover:text-mist-200'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      <div className="sticky bottom-4 flex items-center gap-2 rounded-xl border border-white/10 bg-ink-850/95 p-2 backdrop-blur">
        <button
          type="submit"
          className="flex-1 rounded-lg bg-leaf-400 px-4 py-2.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-leaf-300"
        >
          Show matches{activeCount > 0 ? ` (${activeCount})` : ''}
        </button>
        <button
          type="button"
          onClick={reset}
          className="rounded-lg border border-white/10 px-4 py-2.5 text-sm text-mist-400 transition-colors hover:text-mist-100"
        >
          Reset
        </button>
      </div>
    </form>
  );
}
