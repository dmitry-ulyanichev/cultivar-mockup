import 'server-only';
import { query } from '@/lib/db';

/**
 * Public reads for reviews.
 *
 * Only `approved`, member-authored opinions are returned. Source harvests live
 * in `strain_source_stats` and feed catalog aggregates and chart distributions,
 * but are not shown as community reviews. A pending review is visible to its
 * author through the form's own state, not through this module, so there is no
 * path here that leaks an unmoderated opinion.
 */

export interface PublicReviewMedia {
  id: string;
  type: 'photo' | 'video';
  url: string;
  posterUrl: string | null;
  caption: string | null;
  stage: string | null;
  durationSeconds: number | null;
}

export interface PublicReview {
  id: string;
  handle: string;
  rating: number | null;
  sativaPerceivedPct: number | null;
  body: string | null;
  createdAt: string;
  likedTraits: string[];
  media: PublicReviewMedia[];
  environment: string | null;
  growDifficulty: string | null;
  odorLevel: string | null;
  cycleDays: number | null;
  flowerDays: number | null;
  yieldGPlant: number | null;
  matureHeightCm: number | null;
}

/** All approved opinions, source harvests included via source stats, used for the profile review tier. */
export async function getApprovedReviewCount(
  strainId: string
): Promise<number> {
  const rows = await query<{ count: string }>(
    `select (
        coalesce((select harvest_count from strain_source_stats where strain_id = $1), 0)
        + (select count(*)
             from strain_opinions
            where strain_id = $1
              and origin = 'user'
              and status = 'approved'
              and deleted_at is null)
      )::text as count`,
    [strainId]
  );
  return Number(rows[0]?.count ?? 0);
}

/** Approved member reviews only, matching what the reviews section displays. */
export async function getApprovedMemberReviewCount(
  strainId: string
): Promise<number> {
  const rows = await query<{ count: string }>(
    `select count(*)::text as count
       from strain_opinions
      where strain_id = $1
        and origin = 'user'
        and status = 'approved'
        and deleted_at is null`,
    [strainId]
  );
  return Number(rows[0]?.count ?? 0);
}

export async function getApprovedReviews(
  strainId: string,
  limit = 20
): Promise<PublicReview[]> {
  const rows = await query<{
    id: string;
    handle: string;
    rating: string | null;
    sativa_perceived_pct: number | null;
    body: string | null;
    created_at: Date;
    liked_traits: string[] | null;
    environment: string | null;
    grow_difficulty: string | null;
    odor_level: string | null;
    cycle_days: number | null;
    flower_days: number | null;
    yield_g_per_plant: string | null;
    mature_height_cm: string | null;
  }>(
    // Only member-authored reviews are shown publicly. Source harvests live in
    // strain_source_stats and feed catalog aggregates/chart distributions.
    `select o.id,
            coalesce(u.handle, 'Grower') as handle,
            o.rating, o.sativa_perceived_pct, o.body, o.created_at,
            o.environment, o.grow_difficulty, o.odor_level,
            o.cycle_days, o.flower_days, o.yield_g_per_plant,
            o.mature_height_cm,
            array_remove(array_agg(t.trait_key) filter (where t.sentiment = 'liked'), null) as liked_traits
       from strain_opinions o
       left join profiles p on p.id = o.profile_id
       left join users u on u.id = p.user_id
       left join opinion_traits t on t.opinion_id = o.id
      where o.strain_id = $1
        and o.origin = 'user'
        and o.status = 'approved'
        and o.deleted_at is null
      group by o.id, u.handle
      order by o.approved_at desc nulls last, o.created_at desc
      limit $2`,
    [strainId, limit]
  );

  if (rows.length === 0) return [];

  const mediaRows = await query<{
    id: string;
    opinion_id: string;
    type: string;
    url: string;
    poster_url: string | null;
    caption: string | null;
    stage: string | null;
    duration_seconds: string | null;
  }>(
    `select id, opinion_id, type, url, poster_url, caption, stage,
            duration_seconds
       from opinion_media
      where opinion_id = any($1::uuid[])
        and status = 'approved'
        and deleted_at is null
      order by created_at asc`,
    [rows.map((row) => row.id)]
  );

  const mediaByOpinion = new Map<string, PublicReviewMedia[]>();
  for (const media of mediaRows) {
    const list = mediaByOpinion.get(media.opinion_id) ?? [];
    list.push({
      id: media.id,
      type: media.type === 'image' ? 'photo' : 'video',
      url: media.url,
      posterUrl: media.poster_url,
      caption: media.caption,
      stage: media.stage,
      durationSeconds:
        media.duration_seconds === null ? null : Number(media.duration_seconds),
    });
    mediaByOpinion.set(media.opinion_id, list);
  }

  return rows.map((row) => ({
    id: row.id,
    handle: row.handle,
    rating: row.rating === null ? null : Number(row.rating),
    sativaPerceivedPct: row.sativa_perceived_pct,
    body: row.body,
    createdAt: row.created_at.toISOString(),
    likedTraits: row.liked_traits ?? [],
    media: mediaByOpinion.get(row.id) ?? [],
    environment: row.environment,
    growDifficulty: row.grow_difficulty,
    odorLevel: row.odor_level,
    cycleDays: row.cycle_days,
    flowerDays: row.flower_days,
    yieldGPlant:
      row.yield_g_per_plant === null ? null : Number(row.yield_g_per_plant),
    matureHeightCm:
      row.mature_height_cm === null ? null : Number(row.mature_height_cm),
  }));
}
