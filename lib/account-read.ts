import 'server-only';
import { query } from '@/lib/db';
import type { AuthUser } from '@/lib/auth';

/**
 * Account-surface reads.
 *
 * Admin scope is checked by the caller against `getAuthUser().isAdmin`; these
 * queries assume the caller already decided that.
 */

export interface PendingReviewMedia {
  id: string;
  type: 'photo' | 'video';
  url: string;
  caption: string | null;
}

export interface PendingReview {
  id: string;
  handle: string;
  strainName: string;
  breederSlug: string;
  strainSlug: string;
  rating: number | null;
  body: string | null;
  sativaPerceivedPct: number | null;
  createdAt: string;
  media: PendingReviewMedia[];
}

export async function getPendingReviews(limit = 50): Promise<PendingReview[]> {
  const rows = await query<{
    id: string;
    handle: string;
    name: string;
    breeder_slug: string;
    strain_slug: string;
    rating: string | null;
    body: string | null;
    sativa_perceived_pct: number | null;
    created_at: Date;
  }>(
    `select o.id, u.handle, s.name,
            b.slug as breeder_slug, s.slug as strain_slug,
            o.rating, o.body, o.sativa_perceived_pct, o.created_at
       from strain_opinions o
       join profiles p on p.id = o.profile_id
       join users u on u.id = p.user_id
       join strains s on s.id = o.strain_id
       join breeders b on b.id = s.breeder_id
      where o.status = 'pending'
        and o.deleted_at is null
      order by o.created_at asc
      limit $1`,
    [limit]
  );

  if (rows.length === 0) return [];

  const mediaRows = await query<{
    id: string;
    opinion_id: string;
    type: string;
    url: string;
    caption: string | null;
  }>(
    `select id, opinion_id, type, url, caption
       from opinion_media
      where opinion_id = any($1::uuid[])
        and deleted_at is null
      order by created_at asc`,
    [rows.map((row) => row.id)]
  );

  const mediaByOpinion = new Map<string, PendingReviewMedia[]>();
  for (const item of mediaRows) {
    const list = mediaByOpinion.get(item.opinion_id) ?? [];
    list.push({
      id: item.id,
      type: item.type === 'image' ? 'photo' : 'video',
      url: item.url,
      caption: item.caption,
    });
    mediaByOpinion.set(item.opinion_id, list);
  }

  return rows.map((row) => ({
    id: row.id,
    handle: row.handle,
    strainName: row.name,
    breederSlug: row.breeder_slug,
    strainSlug: row.strain_slug,
    rating: row.rating === null ? null : Number(row.rating),
    body: row.body,
    sativaPerceivedPct: row.sativa_perceived_pct,
    createdAt: row.created_at.toISOString(),
    media: mediaByOpinion.get(row.id) ?? [],
  }));
}

export interface AuthoredReview {
  id: string;
  strainName: string;
  breederSlug: string;
  strainSlug: string;
  status: string;
  rating: number | null;
  body: string | null;
  createdAt: string;
  /** Why the AI rejected it, when it did. Survives reloads. */
  rejectionReason: string | null;
}

export async function getAuthoredReviews(
  user: AuthUser,
  limit = 50
): Promise<AuthoredReview[]> {
  const rows = await query<{
    id: string;
    name: string;
    breeder_slug: string;
    strain_slug: string;
    status: string;
    rating: string | null;
    body: string | null;
    created_at: Date;
    ai_verdict: { reason?: string } | null;
  }>(
    `select o.id, s.name,
            b.slug as breeder_slug, s.slug as strain_slug,
            o.status, o.rating, o.body, o.created_at, o.ai_verdict
       from strain_opinions o
       join strains s on s.id = o.strain_id
       join breeders b on b.id = s.breeder_id
      where o.profile_id = $1
        and o.deleted_at is null
      order by o.created_at desc
      limit $2`,
    [user.profileId, limit]
  );

  return rows.map((row) => ({
    id: row.id,
    strainName: row.name,
    breederSlug: row.breeder_slug,
    strainSlug: row.strain_slug,
    status: row.status,
    rating: row.rating === null ? null : Number(row.rating),
    body: row.body,
    createdAt: row.created_at.toISOString(),
    rejectionReason: row.ai_verdict?.reason ?? null,
  }));
}

export interface UserNotification {
  id: string;
  type: string;
  opinionId: string | null;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

/**
 * The recipient's notifications, newest first.
 *
 * Nothing marks these read yet: there is no notification surface beyond this
 * list, so an unread badge would have no meaning. `read_at` is carried through
 * so the panel can show state once that exists.
 */
export async function getNotifications(
  user: AuthUser,
  limit = 30
): Promise<UserNotification[]> {
  const rows = await query<{
    id: string;
    type: string;
    opinion_id: string | null;
    payload: Record<string, unknown>;
    read_at: Date | null;
    created_at: Date;
  }>(
    `select id, type, opinion_id, payload, read_at, created_at
       from notifications
      where recipient_profile_id = $1
      order by created_at desc
      limit $2`,
    [user.profileId, limit]
  );

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    opinionId: row.opinion_id,
    payload: row.payload,
    readAt: row.read_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
  }));
}
