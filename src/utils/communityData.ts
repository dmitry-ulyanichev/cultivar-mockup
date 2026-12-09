import {
  DistributionRange,
  EaseBreakdown,
  EffectKey,
  FlavorKey,
  ReviewTier,
  SativaIndicaVote,
  SmellBreakdown,
  Strain,
  StrainReview,
} from '../types/strain';

function legacyBaseReviewCount(tier: ReviewTier): number {
  switch (tier) {
    case '100+':
      return 120;
    case '50+':
      return 65;
    case '20+':
      return 30;
    case '5+':
      return 12;
  }
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function mergeDistribution(
  base: DistributionRange,
  additions: number[],
  roundToInt: boolean
): DistributionRange {
  if (additions.length === 0) return base;

  const format = (v: number) =>
    roundToInt ? Math.round(v) : Math.round(v * 10) / 10;

  if (base.rawValues && base.rawValues.length > 0) {
    const combined = [...base.rawValues, ...additions].sort((a, b) => a - b);
    const mean =
      combined.reduce((sum, v) => sum + v, 0) / combined.length;
    return {
      ...base,
      rawValues: combined,
      min: format(combined[0]),
      typicalLow: format(quantile(combined, 0.25)),
      median: format(quantile(combined, 0.5)),
      average: Math.round(mean * 10) / 10,
      typicalHigh: format(quantile(combined, 0.75)),
      max: format(combined[combined.length - 1]),
    };
  }

  if (base.buckets && base.buckets.length > 0) {
    const nextBuckets = base.buckets.map((b) => ({ ...b }));
    for (const val of additions) {
      const rounded = Math.round(val);
      const existing = nextBuckets.find(
        (b) => b.end === undefined && b.value === rounded
      );
      if (existing) {
        existing.count += 1;
      } else {
        nextBuckets.push({ value: rounded, count: 1 });
      }
    }
    nextBuckets.sort((a, b) => a.value - b.value);

    const expanded: number[] = [];
    for (const b of nextBuckets) {
      const mid = b.end !== undefined ? (b.value + b.end) / 2 : b.value;
      for (let i = 0; i < b.count; i++) expanded.push(mid);
    }
    expanded.sort((a, b) => a - b);
    const mean = expanded.reduce((sum, v) => sum + v, 0) / expanded.length;

    return {
      ...base,
      buckets: nextBuckets,
      min: format(expanded[0]),
      typicalLow: format(quantile(expanded, 0.25)),
      median: format(quantile(expanded, 0.5)),
      average: Math.round(mean * 10) / 10,
      typicalHigh: format(quantile(expanded, 0.75)),
      max: format(expanded[expanded.length - 1]),
    };
  }

  // Fallback for strains without raw/bucket arrays: gently update weighted average & bounds
  const legacyWeight = 16;
  const baseMean = base.average ?? base.median;
  const totalAdd = additions.reduce((sum, v) => sum + v, 0);
  const nextAvg =
    (baseMean * legacyWeight + totalAdd) / (legacyWeight + additions.length);

  return {
    ...base,
    min: Math.min(base.min, ...additions),
    max: Math.max(base.max, ...additions),
    average: Math.round(nextAvg * 10) / 10,
  };
}

/**
 * Merges approved user-submitted reviews alongside legacy DB data so community
 * contributions directly update ratings, flavor/effect profiles, Sativa/Indica
 * balance, ease/smell distributions, and grow ranges.
 */
export function mergeStrainWithCommunityReviews(
  strain: Strain,
  reviews: StrainReview[]
): Strain {
  const approved = reviews.filter(
    (r) => r.strainId === strain.id && r.status === 'approved'
  );
  if (approved.length === 0) return strain;

  // 1. Weighted star rating
  const legacyN = legacyBaseReviewCount(strain.reviewTier);
  const communityRatingSum = approved.reduce((sum, r) => sum + r.rating, 0);
  const blendedRating =
    Math.round(
      ((strain.rating * legacyN + communityRatingSum) /
        (legacyN + approved.length)) *
        10
    ) / 10;

  // 2. Flavor mentions
  const flavorProfile: Partial<Record<FlavorKey, number>> = {
    ...strain.flavorProfile,
  };
  for (const r of approved) {
    for (const f of r.structured.flavors ?? []) {
      flavorProfile[f] = (flavorProfile[f] ?? 0) + 1;
    }
  }

  // 3. Effect mentions
  const effectsProfile: Partial<Record<EffectKey, number>> = {
    ...strain.effectsProfile,
  };
  for (const r of approved) {
    for (const e of r.structured.effects ?? []) {
      effectsProfile[e] = (effectsProfile[e] ?? 0) + 1;
    }
  }

  // 4. Sativa/Indica balance votes
  const indicaEntries = approved
    .map((r) => r.structured.indicaPercent)
    .filter((v): v is number => typeof v === 'number');
  let sativaIndicaVotes = strain.sativaIndicaVotes;
  if (indicaEntries.length > 0 && sativaIndicaVotes) {
    const map = new Map<number, number>();
    for (const v of sativaIndicaVotes) {
      map.set(v.indicaPercent, (map.get(v.indicaPercent) ?? 0) + v.count);
    }
    for (const pct of indicaEntries) {
      const snapped = Math.round(pct / 5) * 5;
      map.set(snapped, (map.get(snapped) ?? 0) + 1);
    }
    sativaIndicaVotes = Array.from(map.entries())
      .map(([indicaPercent, count]): SativaIndicaVote => ({
        indicaPercent,
        count,
      }))
      .sort((a, b) => a.indicaPercent - b.indicaPercent);
  }

  // 5. Ease of growing
  const easeVotes = approved
    .map((r) => r.structured.ease)
    .filter((v): v is NonNullable<typeof v> => Boolean(v));
  let easeOfGrowing: EaseBreakdown = strain.easeOfGrowing;
  if (easeVotes.length > 0) {
    // Legacy ease percentages represent roughly 25 grower reports
    const baseWeight = 25;
    let easy = (strain.easeOfGrowing.easy / 100) * baseWeight;
    let medium = (strain.easeOfGrowing.medium / 100) * baseWeight;
    let hard = (strain.easeOfGrowing.hard / 100) * baseWeight;
    for (const v of easeVotes) {
      if (v === 'Easy') easy += 1;
      else if (v === 'Medium') medium += 1;
      else hard += 1;
    }
    const total = easy + medium + hard || 1;
    const easyPct = Math.round((easy / total) * 100);
    const mediumPct = Math.round((medium / total) * 100);
    const hardPct = Math.max(0, 100 - easyPct - mediumPct);
    easeOfGrowing = { easy: easyPct, medium: mediumPct, hard: hardPct };
  }

  // 6. Smell during flowering
  const odorVotes = approved
    .map((r) => r.structured.odor)
    .filter((v): v is NonNullable<typeof v> => Boolean(v));
  let smellDuringFlowering: SmellBreakdown | undefined =
    strain.smellDuringFlowering;
  if (odorVotes.length > 0) {
    const base: SmellBreakdown = smellDuringFlowering
      ? { ...smellDuringFlowering }
      : strain.odorLevel === 'Low'
        ? { none: 3, weak: 10, medium: 5, strong: 1 }
        : strain.odorLevel === 'Medium'
          ? { none: 1, weak: 4, medium: 12, strong: 4 }
          : { none: 0, weak: 2, medium: 7, strong: 14 };
    for (const o of odorVotes) {
      if (o === 'Weak') base.weak += 1;
      else if (o === 'Medium') base.medium += 1;
      else base.strong += 1;
    }
    smellDuringFlowering = base;
  }

  // 7. Grow duration, height, yield per plant
  const durationAdds = approved
    .map((r) => r.structured.durationWeeks)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const heightAdds = approved
    .map((r) => r.structured.heightCm)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const yieldAdds = approved
    .map((r) => r.structured.yieldGPlant)
    .filter((v): v is number => typeof v === 'number' && v > 0);

  return {
    ...strain,
    rating: blendedRating,
    flavorProfile,
    effectsProfile,
    sativaIndicaVotes,
    easeOfGrowing,
    smellDuringFlowering,
    durationWeeks: mergeDistribution(strain.durationWeeks, durationAdds, false),
    heightCm: mergeDistribution(strain.heightCm, heightAdds, true),
    yieldOutdoorGPlant: mergeDistribution(
      strain.yieldOutdoorGPlant,
      yieldAdds,
      true
    ),
  };
}
