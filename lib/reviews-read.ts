import 'server-only';
import { query } from '@/lib/db';

/**
 * Public reads for reviews.
 *
 * Only `approved` opinions are ever returned. A pending review is visible to its
 * author through the form's own state, not through this module, so there is no
 * path here that leaks an unmoderated opinion.
 */

export interface PublicReview {
  id: string;
  handle: string;
  rating: number | null;
  sativaPerceivedPct: number | null;
  body: string | null;
  createdAt: string;
  likedTraits: string[];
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
  }>(
    `select o.id, u.handle, o.rating, o.sativa_perceived_pct, o.body, o.created_at,
            array_remove(array_agg(t.trait_key) filter (where t.sentiment = 'liked'), null) as liked_traits
       from strain_opinions o
       join profiles p on p.id = o.profile_id
       join users u on u.id = p.user_id
       left join opinion_traits t on t.opinion_id = o.id
      where o.strain_id = $1
        and o.status = 'approved'
        and o.deleted_at is null
      group by o.id, u.handle
      order by o.approved_at desc nulls last, o.created_at desc
      limit $2`,
    [strainId, limit]
  );

  return rows.map((row) => ({
    id: row.id,
    handle: row.handle,
    rating: row.rating === null ? null : Number(row.rating),
    sativaPerceivedPct: row.sativa_perceived_pct,
    body: row.body,
    createdAt: row.created_at.toISOString(),
    likedTraits: row.liked_traits ?? [],
  }));
}
