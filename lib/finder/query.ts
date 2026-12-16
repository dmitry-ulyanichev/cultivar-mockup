import 'server-only';
import { rankMatches, type Criterion } from './scoring';
import {
  loadScoringCandidate,
  loadScoringCandidates,
  toSummary,
  type FinderCandidate,
} from './candidates';
import type {
  FinderMatchRow,
  FinderMatchesResponse,
  FinderStrainSummary,
} from './types';

/**
 * Loads the catalog into memory and scores it.
 *
 * Correct and simple at this size (tens of strains). When the catalog grows
 * into the thousands, push the scalar filters (odor, duration, height, yield)
 * into SQL first and only score the surviving rows.
 */
async function loadProfiles(): Promise<FinderCandidate[]> {
  return loadScoringCandidates();
}

export interface RunFinderOptions {
  /** Number of rows to return. */
  limit?: number;
  /** Zero-based row offset. */
  offset?: number;
}

/**
 * Minimum displayed match percentage.
 *
 * The scorer maps every candidate into a 42–98 band, so without a floor a
 * "refined" search still returns the whole catalog. 70 is a temporary product
 * choice: it hides the weakest tail while the scores still come only from
 * catalog traits. Once opinion-based signals exist this should be a tunable
 * setting rather than a constant.
 */
const MIN_MATCH_PERCENT = 70;

/**
 * Scores the catalog for a finder run.
 *
 * Returns one page of ranked matches plus the total count, so the client can
 * request more without ever holding the full catalog.
 */
export async function runFinder(
  criteria: Criterion[],
  referenceStrainId?: string | null,
  options: RunFinderOptions = {}
): Promise<FinderMatchesResponse> {
  const empty: FinderMatchesResponse = {
    matches: [],
    total: 0,
    reference: null,
  };
  if (criteria.length === 0 && !referenceStrainId) return empty;

  const profiles = await loadProfiles();
  const referenceProfile = referenceStrainId
    ? profiles.find((profile) => profile.id === referenceStrainId) ??
      (await loadScoringCandidate(referenceStrainId))
    : null;

  const ranked = rankMatches(
    profiles,
    criteria,
    referenceProfile ?? undefined
  ).filter((match) => match.matchPercent >= MIN_MATCH_PERCENT);

  const limit = Math.min(50, Math.max(1, Math.floor(options.limit ?? 5)));
  const offset = Math.max(0, Math.floor(options.offset ?? 0));

  const byId = new Map(profiles.map((profile) => [profile.id, profile]));
  const matches: FinderMatchRow[] = [];

  for (const match of ranked.slice(offset, offset + limit)) {
    const candidate = byId.get(match.strainId);
    if (!candidate) continue;
    matches.push({
      ...toSummary(candidate),
      strainId: candidate.id,
      rating: candidate.rating,
      matchPercent: match.matchPercent,
      traitScores: match.traitScores,
    });
  }

  return {
    matches,
    total: ranked.length,
    reference: referenceProfile ? toSummary(referenceProfile) : null,
  };
}

/** Lookup for a single candidate summary, used to hydrate a URL reference. */
export async function getFinderReference(
  id: string
): Promise<FinderStrainSummary | null> {
  const candidate = await loadScoringCandidate(id);
  return candidate ? toSummary(candidate) : null;
}
