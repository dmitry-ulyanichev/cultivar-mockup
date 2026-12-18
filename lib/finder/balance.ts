/**
 * Sativa–indica consensus math — pure functions, no I/O.
 *
 * Ported from the mockup's `SativaIndicaRidgeChart`: a Huber-weighted mean of
 * the individual grower votes. Ordinary averages let a handful of extreme
 * sativa-leaning reports drag a strain's balance toward Sativa; Huber weighting
 * caps the influence of those outliers relative to the median (MAD-scaled
 * cutoff), which keeps the reported balance closer to the bulk of the reports.
 */

export interface SativaIndicaVote {
  /** 0 = 100% Sativa, 50 = balanced, 100 = 100% Indica. */
  indicaPercent: number;
  count: number;
}

export interface HuberConsensus {
  huberMean: number;
  rawMean: number;
  typicalLow: number;
  typicalHigh: number;
  weightedVotes: Array<{
    indicaPercent: number;
    count: number;
    weight: number;
  }>;
  totalWeighted: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 50;
  const index = (sorted.length - 1) * p;
  const low = Math.floor(index);
  const high = Math.ceil(index);
  if (low === high) return sorted[low];
  return sorted[low] + (sorted[high] - sorted[low]) * (index - low);
}

function weightedPercentile(
  pairs: Array<{ value: number; weight: number }>,
  p: number
): number {
  if (pairs.length === 0) return 50;
  const sorted = [...pairs].sort((a, b) => a.value - b.value);
  const totalWeight = sorted.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0) return 50;
  const target = totalWeight * p;
  let cumulative = 0;
  for (const item of sorted) {
    cumulative += item.weight;
    if (cumulative >= target) return item.value;
  }
  return sorted[sorted.length - 1].value;
}

/** Raw sativa percentages from approved opinions become weighted indica votes. */
export function sativaSamplesToVotes(
  sativaSamples: number[]
): SativaIndicaVote[] {
  return sativaSamples
    .filter((sample) => Number.isFinite(sample))
    .map((sample) => ({
      indicaPercent: 100 - Math.max(0, Math.min(100, sample)),
      count: 1,
    }));
}

export function computeHuberConsensus(
  votes: SativaIndicaVote[]
): HuberConsensus {
  const samples: number[] = [];
  for (const vote of votes) {
    const count = Math.max(0, Math.round(vote.count));
    for (let i = 0; i < count; i += 1) {
      samples.push(Math.max(0, Math.min(100, vote.indicaPercent)));
    }
  }
  samples.sort((a, b) => a - b);

  if (samples.length === 0) {
    return {
      huberMean: 50,
      rawMean: 50,
      typicalLow: 40,
      typicalHigh: 60,
      weightedVotes: [],
      totalWeighted: 0,
    };
  }

  const rawMean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  const median = percentile(samples, 0.5);
  const absDevs = samples
    .map((value) => Math.abs(value - median))
    .sort((a, b) => a - b);
  const mad = percentile(absDevs, 0.5);
  // Floor sigma slightly so tightly clustered distributions never degenerate.
  const sigma = Math.max(6, 1.4826 * mad);
  const delta = 1.345 * sigma;

  let mu = median;
  for (let iteration = 0; iteration < 80; iteration += 1) {
    let weightSum = 0;
    let weightedSum = 0;
    for (const value of samples) {
      const residual = Math.abs(value - mu);
      const weight = residual <= delta ? 1 : delta / residual;
      weightSum += weight;
      weightedSum += weight * value;
    }
    const nextMu = weightSum > 0 ? weightedSum / weightSum : mu;
    if (Math.abs(nextMu - mu) < 1e-6) {
      mu = nextMu;
      break;
    }
    mu = nextMu;
  }

  const weightedVotes = votes.map((vote) => {
    const residual = Math.abs(vote.indicaPercent - mu);
    const weight = residual <= delta ? 1 : delta / residual;
    return { ...vote, weight };
  });

  const totalWeighted = weightedVotes.reduce(
    (sum, vote) => sum + vote.count * vote.weight,
    0
  );
  const weightedPairs = weightedVotes.map((vote) => ({
    value: vote.indicaPercent,
    weight: vote.count * vote.weight,
  }));

  const typicalLow = Math.max(
    0,
    Math.min(100, weightedPercentile(weightedPairs, 0.25))
  );
  const typicalHigh = Math.max(
    typicalLow,
    Math.min(100, weightedPercentile(weightedPairs, 0.75))
  );

  return {
    huberMean: Math.max(0, Math.min(100, mu)),
    rawMean,
    typicalLow,
    typicalHigh,
    weightedVotes,
    totalWeighted,
  };
}

/**
 * Effective sativa share for display and finder scoring.
 *
 * Uses Huber consensus over approved perceived-balance samples when present,
 * otherwise falls back to the catalog summary. Mirrors the mockup's
 * `getEffectiveSativaIndicaBalance`, which rounds the indica consensus before
 * deriving the sativa share.
 */
export function getEffectiveSativaRatio(
  sativaRatio: number | null,
  sativaSamples?: number[] | null
): number | null {
  const samples = (sativaSamples ?? []).filter((sample) =>
    Number.isFinite(sample)
  );
  if (samples.length > 0) {
    const { huberMean } = computeHuberConsensus(
      sativaSamplesToVotes(samples)
    );
    return 100 - Math.round(huberMean);
  }
  if (sativaRatio === null || !Number.isFinite(sativaRatio)) return null;
  return sativaRatio;
}
