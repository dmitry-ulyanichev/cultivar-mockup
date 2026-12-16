/**
 * Strain-to-strain similarity — pure functions, no I/O.
 *
 * Used when a run names a reference strain ("something like this one"). The
 * finder then blends two signals: how well a candidate satisfies the explicit
 * criteria, and how similar it is to the strain the user already knows they
 * like. Naming a strain is itself a statement of taste, so a reference run with
 * no criteria still produces a ranking.
 *
 * Weights follow the mockup, which tuned them against this catalog.
 */

import type { StrainProfile } from './scoring';

const W_FLAVOR = 0.32;
const W_EFFECT = 0.34;
const W_SATIVA = 0.14;
const W_DURATION = 0.08;
const W_EASE = 0.06;
const W_SEED = 0.06;

/** Cosine similarity over the trait keys of one family. */
function familySimilarity(
  a: Record<string, number>,
  b: Record<string, number>,
  family: 'flavor' | 'effect'
): number {
  const prefix = `${family}:`;
  const aKeys = Object.keys(a).filter((key) => key.startsWith(prefix));
  const bKeys = Object.keys(b).filter((key) => key.startsWith(prefix));

  if (aKeys.length === 0 || bKeys.length === 0) return 0;

  let dot = 0;
  let magA = 0;
  let magB = 0;

  const seen = new Set([...aKeys, ...bKeys]);
  for (const key of seen) {
    const av = a[key] ?? 0;
    const bv = b[key] ?? 0;
    dot += av * bv;
    magA += av * av;
    magB += bv * bv;
  }

  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * A 0..1 similarity between two strains.
 *
 * Every component degrades gracefully on missing data: a null sativa ratio
 * contributes a neutral 0.5 rather than a misleading 0 or 1, because "unknown"
 * is not the same as "different".
 */
export function strainSimilarity(
  reference: StrainProfile,
  candidate: StrainProfile
): number {
  const flavor = familySimilarity(reference.traits, candidate.traits, 'flavor');
  const effect = familySimilarity(reference.traits, candidate.traits, 'effect');

  const sativa =
    reference.sativaRatio === null || candidate.sativaRatio === null
      ? 0.5
      : clamp01(
          1 - Math.abs(reference.sativaRatio - candidate.sativaRatio) / 100
        );

  // Duration is only comparable within one seed type: an autoflower's
  // seed-to-harvest weeks and a photoperiod's flowering weeks are different
  // clocks. Across types this contributes a neutral 0.5 rather than a false
  // similarity or a false mismatch.
  const duration =
    reference.durationWeeks === null ||
    candidate.durationWeeks === null ||
    reference.seedType === null ||
    candidate.seedType === null ||
    reference.seedType !== candidate.seedType
      ? 0.5
      : clamp01(
          1 - Math.abs(reference.durationWeeks - candidate.durationWeeks) / 6
        );

  const ease =
    reference.easeEasy === null || candidate.easeEasy === null
      ? 0.5
      : clamp01(1 - Math.abs(reference.easeEasy - candidate.easeEasy) / 100);

  const seed =
    reference.seedType === null || candidate.seedType === null
      ? 0.5
      : reference.seedType === candidate.seedType
        ? 1
        : 0.65;

  return (
    flavor * W_FLAVOR +
    effect * W_EFFECT +
    sativa * W_SATIVA +
    duration * W_DURATION +
    ease * W_EASE +
    seed * W_SEED
  );
}
