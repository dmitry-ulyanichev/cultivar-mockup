import 'server-only';
import { query } from '@/lib/db';
import type { AuthUser } from '@/lib/auth';

/**
 * Account-surface reads.
 *
 * Admin scope is checked by the caller against `getAuthUser().isAdmin`; these
 * queries assume the caller already decided that.
 */

export interface PendingReview {
  id: string;
  handle: string;
  strainName: string;
  legacyId: string;
  rating: number | null;
  body: string | null;
  sativaPerceivedPct: number | null;
  createdAt: string;
}

export async function getPendingReviews(limit = 50): Promise<PendingReview[]> {
  const rows = await query<{
    id: string;
    handle: string;
    name: string;
    legacy_id: string;
    rating: string | null;
    body: string | null;
    sativa_perceived_pct: number | null;
    created_at: Date;
  }>(
    `select o.id, u.handle, s.name, s.legacy_id, o.rating, o.body,
            o.sativa_perceived_pct, o.created_at
       from strain_opinions o
       join profiles p on p.id = o.profile_id
       join users u on u.id = p.user_id
       join strains s on s.id = o.strain_id
      where o.status = 'pending'
        and o.deleted_at is null
      order by o.created_at asc
      limit $1`,
    [limit]
  );

  return rows.map((row) => ({
    id: row.id,
    handle: row.handle,
    strainName: row.name,
    legacyId: row.legacy_id,
    rating: row.rating === null ? null : Number(row.rating),
    body: row.body,
    sativaPerceivedPct: row.sativa_perceived_pct,
    createdAt: row.created_at.toISOString(),
  }));
}

export interface AuthoredReview {
  id: string;
  strainName: string;
  legacyId: string;
  status: string;
  rating: number | null;
  body: string | null;
  createdAt: string;
}

export async function getAuthoredReviews(
  user: AuthUser,
  limit = 50
): Promise<AuthoredReview[]> {
  const rows = await query<{
    id: string;
    name: string;
    legacy_id: string;
    status: string;
    rating: string | null;
    body: string | null;
    created_at: Date;
  }>(
    `select o.id, s.name, s.legacy_id, o.status, o.rating, o.body, o.created_at
       from strain_opinions o
       join strains s on s.id = o.strain_id
      where o.profile_id = $1
        and o.deleted_at is null
      order by o.created_at desc
      limit $2`,
    [user.profileId, limit]
  );

  return rows.map((row) => ({
    id: row.id,
    strainName: row.name,
    legacyId: row.legacy_id,
    status: row.status,
    rating: row.rating === null ? null : Number(row.rating),
    body: row.body,
    createdAt: row.created_at.toISOString(),
  }));
}
