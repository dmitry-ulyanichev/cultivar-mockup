/**
 * Criteria diffing — pure functions, no I/O.
 *
 * The finder keeps its state in the URL, so every Apply delivers the full
 * selected set and the server has no memory of the previous one. Turning two
 * snapshots into added/updated/removed is therefore the core of the event
 * write, and it is worth testing on its own.
 */

import type { Criterion } from './scoring';

export interface ActiveCriterion {
  traitKey: string;
  values: string[];
  selectionRank: number;
}

export interface CriterionChange {
  traitKey: string;
  values: string[];
  selectionRank: number;
}

export interface CriteriaDiff {
  added: CriterionChange[];
  updated: CriterionChange[];
  removed: { traitKey: string; values: string[] }[];
}

/**
 * Compares values as sets.
 *
 * Multi-select pills can be toggled off and on again in a different order
 * without changing what the user asked for. Treating a reorder as an edit would
 * emit an `updated` event for a no-op and pollute the affinity signal.
 */
function sameValues(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].sort();
  const right = [...b].sort();
  return left.every((value, index) => value === right[index]);
}

/**
 * Describes how `incoming` differs from `existing`.
 *
 * New criteria take the next selection ranks after the highest existing one, so
 * `selection_rank` keeps recording the order the user added traits for the life
 * of the run.
 */
export function diffCriteria(
  existing: ActiveCriterion[],
  incoming: Criterion[]
): CriteriaDiff {
  const byKey = new Map(existing.map((item) => [item.traitKey, item]));
  const incomingKeys = new Set<string>(
    incoming.map((criterion) => criterion.type)
  );

  let nextRank =
    existing.reduce((max, item) => Math.max(max, item.selectionRank), -1) + 1;

  const diff: CriteriaDiff = { added: [], updated: [], removed: [] };

  for (const criterion of incoming) {
    const current = byKey.get(criterion.type);

    if (!current) {
      diff.added.push({
        traitKey: criterion.type,
        values: criterion.values,
        selectionRank: nextRank,
      });
      nextRank += 1;
      continue;
    }

    if (!sameValues(current.values, criterion.values)) {
      diff.updated.push({
        traitKey: criterion.type,
        values: criterion.values,
        selectionRank: current.selectionRank,
      });
    }
  }

  for (const item of existing) {
    if (!incomingKeys.has(item.traitKey)) {
      diff.removed.push({ traitKey: item.traitKey, values: item.values });
    }
  }

  return diff;
}
