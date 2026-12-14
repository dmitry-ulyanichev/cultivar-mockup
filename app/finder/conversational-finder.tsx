'use client';

import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { FINDER_OPTIONS } from '@/lib/finder/options';
import { rankMatches, type Criterion, type TraitType } from '@/lib/finder/scoring';
import type { FinderCandidate } from '@/lib/finder/candidates';

/**
 * The conversational finder.
 *
 * Two things are deliberately different from the server-rendered finder this
 * replaces:
 *
 *   - Ranking happens here, on every keystroke of a pill, because the catalog is
 *     a few kilobytes and the mockup's whole feel depends on instant results.
 *   - A run can name a reference strain, which makes the selected traits *also*
 *     an opinion draft about that strain. That is why `reference` is sent with
 *     every apply: the server decides whether the run is a filter or a prefill.
 *
 * The URL stays in sync via replaceState so a result set remains shareable, but
 * it is a mirror of local state rather than the source of truth.
 */

interface Props {
  candidates: FinderCandidate[];
  initialCriteria: Criterion[];
  initialReferenceId: string | null;
}

interface ReferenceChoice {
  id: string;
  name: string;
  breeder: string;
}

/** Fire-and-forget report so the server can diff and record events. */
function reportApply(
  criteria: Criterion[],
  referenceStrainId: string | null
) {
  void fetch('/api/finder', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'finder_apply',
      applyId: crypto.randomUUID(),
      referenceStrainId,
      criteria,
    }),
    keepalive: true,
  }).catch(() => {});
}

function syncUrl(criteria: Criterion[], referenceId: string | null) {
  const params = new URLSearchParams();
  for (const criterion of criteria) {
    if (criterion.values.length > 0) {
      params.set(criterion.type, criterion.values.join(','));
    }
  }
  if (referenceId) params.set('ref', referenceId);

  const query = params.toString();
  window.history.replaceState(null, '', query ? `/finder?${query}` : '/finder');
}

export function ConversationalFinder({
  candidates,
  initialCriteria,
  initialReferenceId,
}: Props) {
  const prefersReducedMotion = useReducedMotion();

  const [criteria, setCriteria] = useState<Criterion[]>(initialCriteria);
  const [referenceId, setReferenceId] = useState<string | null>(
    initialReferenceId
  );
  const [referenceSkipped, setReferenceSkipped] = useState(
    initialCriteria.length > 0 && !initialReferenceId
  );
  const [activeTrait, setActiveTrait] = useState<TraitType | null>(null);

  // Ranking is cheap at this size, but deferring keeps pill taps responsive
  // while React is still committing a large results list.
  const deferredCriteria = useDeferredValue(criteria);

  const reference = useMemo(
    () => candidates.find((candidate) => candidate.id === referenceId),
    [candidates, referenceId]
  );

  const matches = useMemo(
    () => rankMatches(candidates, deferredCriteria, reference),
    [candidates, deferredCriteria, reference]
  );

  const byId = useMemo(
    () => new Map(candidates.map((candidate) => [candidate.id, candidate])),
    [candidates]
  );

  const commit = useCallback(
    (next: Criterion[], nextReference: string | null) => {
      setCriteria(next);
      setReferenceId(nextReference);
      syncUrl(next, nextReference);
      reportApply(next, nextReference);
    },
    []
  );

  const setCriterion = (type: TraitType, values: string[]) => {
    const next = values.length
      ? [...criteria.filter((item) => item.type !== type), { type, values }]
      : criteria.filter((item) => item.type !== type);

    commit(next, referenceId);
  };

  const toggleValue = (type: TraitType, value: string, multi: boolean) => {
    const current = criteria.find((item) => item.type === type)?.values ?? [];

    if (!multi) {
      setCriterion(type, current.includes(value) ? [] : [value]);
      return;
    }

    setCriterion(
      type,
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value]
    );
  };

  const chooseReference = (choice: ReferenceChoice) => {
    setReferenceSkipped(false);
    // Naming a strain makes the run about it; criteria already chosen stay and
    // become answers about that strain.
    commit(criteria, choice.id);
  };

  const skipReference = () => {
    setReferenceSkipped(true);
    commit(criteria, null);
  };

  const clearReference = () => {
    setReferenceSkipped(false);
    commit(criteria, null);
  };

  const reset = () => {
    setActiveTrait(null);
    setReferenceSkipped(false);
    commit([], null);
  };

  const step1Done = Boolean(reference) || referenceSkipped;

  const question = (() => {
    if (!step1Done) {
      return 'Can you name a strain you tried and liked?';
    }
    if (activeTrait) {
      return FINDER_OPTIONS[activeTrait].question;
    }
    if (criteria.length === 0) {
      return reference
        ? `What did you like most about ${reference.name}?`
        : 'What matters most to you in a strain?';
    }
    return reference
      ? `What else did you like about ${reference.name}?`
      : 'What else matters to you?';
  })();

  const remaining = (Object.keys(FINDER_OPTIONS) as TraitType[]).filter(
    (type) => !criteria.some((criterion) => criterion.type === type)
  );

  const activeSpec = activeTrait ? FINDER_OPTIONS[activeTrait] : null;
  const activeValues =
    activeTrait
      ? criteria.find((criterion) => criterion.type === activeTrait)?.values ?? []
      : [];

  return (
    <div className="grid gap-10 lg:grid-cols-[24rem_1fr]">
      <div className="flex flex-col gap-6">
        <motion.div
          key={question}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          aria-live="polite"
          className="min-h-[3.5rem] font-display text-lg font-medium text-mist-100"
        >
          {question}
        </motion.div>

        {!step1Done && (
          <ReferencePicker
            candidates={candidates}
            onChoose={chooseReference}
            onSkip={skipReference}
          />
        )}

        {step1Done && (
          <>
            {reference && (
              <div className="flex items-center justify-between rounded-lg border border-leaf-400/25 bg-leaf-400/10 px-3 py-2 text-xs text-leaf-200">
                <span>
                  Based on <strong>{reference.name}</strong>
                </span>
                <button
                  type="button"
                  onClick={clearReference}
                  className="text-leaf-300 hover:text-leaf-100"
                >
                  Change
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {remaining.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setActiveTrait(type)}
                  className="rounded-full border border-white/12 px-3 py-1.5 text-xs text-mist-300 transition-colors hover:border-leaf-400/50 hover:text-leaf-200"
                >
                  {FINDER_OPTIONS[type].label}
                </button>
              ))}
            </div>

            {activeSpec && activeTrait && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="overflow-hidden"
              >
                <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-ink-900 p-3">
                  {activeSpec.values.map((option) => {
                    const on = activeValues.includes(option.value);
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          toggleValue(activeTrait, option.value, activeSpec.multi)
                        }
                        className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                          on
                            ? 'border-leaf-400/60 bg-leaf-400/15 text-leaf-300'
                            : 'border-white/10 text-mist-400 hover:border-white/25 hover:text-mist-200'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            <AnimatePresence initial={false}>
              {criteria.length > 0 && (
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col gap-2"
                >
                  <p className="text-[11px] uppercase tracking-wider text-mist-600">
                    Your picks
                  </p>
                  {criteria.map((criterion) => {
                    const spec = FINDER_OPTIONS[criterion.type];
                    return (
                      <motion.div
                        key={criterion.type}
                        layout
                        initial={prefersReducedMotion ? false : { opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -8 }}
                        className="flex items-center justify-between rounded-lg border border-white/10 bg-ink-900 px-3 py-2"
                      >
                        <span className="text-xs text-mist-200">
                          <span className="text-mist-500">{spec.label}:</span>{' '}
                          {criterion.values
                            .map(
                              (value) =>
                                spec.values.find((option) => option.value === value)
                                  ?.label ?? value
                            )
                            .join(', ') || 'any'}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${spec.label}`}
                          onClick={() => setCriterion(criterion.type, [])}
                          className="text-mist-600 hover:text-red-400"
                        >
                          ×
                        </button>
                      </motion.div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={reset}
                    className="self-start text-[11px] text-mist-600 hover:text-mist-300"
                  >
                    Start over
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </div>

      <section aria-live="polite" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-mist-500">
          <span className="font-mono tabular-nums">{matches.length} matches</span>
          {reference && (
            <span className="rounded-full border border-leaf-400/25 bg-leaf-400/10 px-2 py-0.5 text-leaf-300">
              like {reference.name}
            </span>
          )}
        </div>

        {matches.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 p-8 text-sm text-mist-500">
            {step1Done
              ? 'Pick a trait, or clear one, to see matches.'
              : 'Name a strain or skip to start matching.'}
          </div>
        ) : (
          <ol className="flex flex-col gap-3">
            {matches.slice(0, 20).map((match) => {
              const strain = byId.get(match.strainId);
              if (!strain) return null;

              return (
                <motion.li
                  key={match.strainId}
                  layout
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border border-white/10 bg-ink-900 p-5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-semibold">
                        <a
                          href={`/strain/${strain.legacyId}`}
                          className="hover:text-leaf-300"
                        >
                          {strain.name}
                        </a>
                      </h2>
                      <p className="text-xs text-mist-500">{strain.breeder}</p>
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

                  {Object.keys(match.traitScores).length > 0 && (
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
                  )}
                </motion.li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

/**
 * Reference picker.
 *
 * Searches the catalog server-side through the finder page's data rather than
 * adding an endpoint: at this size a client-side filter over the shipped
 * candidates is instant and needs no round trip.
 */
function ReferencePicker({
  candidates,
  onChoose,
  onSkip,
}: {
  candidates: FinderCandidate[];
  onChoose: (choice: ReferenceChoice) => void;
  onSkip: () => void;
}) {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    const pool = [...candidates].sort(
      (a, b) => b.popularityViews - a.popularityViews
    );

    if (!term) return pool.slice(0, 7);

    return pool
      .filter(
        (candidate) =>
          candidate.name.toLowerCase().includes(term) ||
          candidate.breeder.toLowerCase().includes(term)
      )
      .slice(0, 8);
  }, [candidates, query]);

  return (
    <div className="flex flex-col gap-3">
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search strains by name or breeder"
        className="w-full rounded-lg border border-white/10 bg-ink-950 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-600 focus:border-leaf-400/60 focus:outline-none"
      />

      <ul className="flex flex-col gap-1">
        {results.map((candidate) => (
          <li key={candidate.id}>
            <button
              type="button"
              onClick={() =>
                onChoose({
                  id: candidate.id,
                  name: candidate.name,
                  breeder: candidate.breeder,
                })
              }
              className="w-full rounded-lg border border-white/10 bg-ink-900 px-3 py-2 text-left text-sm text-mist-200 transition-colors hover:border-leaf-400/50 hover:text-leaf-200"
            >
              {candidate.name}
              <span className="ml-2 text-xs text-mist-600">
                {candidate.breeder}
              </span>
            </button>
          </li>
        ))}
        {results.length === 0 && (
          <li className="px-3 py-2 text-xs text-mist-600">No strains match.</li>
        )}
      </ul>

      <button
        type="button"
        onClick={onSkip}
        className="self-start text-xs text-mist-400 underline-offset-2 hover:text-mist-100 hover:underline"
      >
        Skip — just filter by traits
      </button>
    </div>
  );
}
