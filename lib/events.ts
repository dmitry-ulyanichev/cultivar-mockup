import 'server-only';
import { getPool } from './db';

export type EventType = 'strain_viewed';

/**
 * Finder events are written by `lib/finder/record.ts`, which owns the run-level
 * diff and the idempotency rules for their shapes. They are not routed through
 * `recordEngagement`: a finder Apply carries criteria, not engagement.
 */

export interface EngagementPayload {
  dwellMs?: number;
  maxScrollPct?: number;
  clickCount?: number;
  source?: string;
}

export interface RecordEngagementArgs {
  profileId: string;
  sessionId: string;
  /**
   * Null for page-level surfaces (home, finder) that are not about one strain.
   * The event is still worth keeping: it is how funnel drop-off is measured.
   */
  strainId?: string | null;
  viewId?: string;
  payload?: EngagementPayload;
}

/** Dwell at or above this counts as an engaged view. */
const ENGAGED_DWELL_MS = 15_000;

/**
 * Records an engagement event and updates the strain projection in one
 * transaction, per the design decisions.
 *
 * Deduplication is not applied here. The client sends one event per visit and
 * the projection counts them; a time-window dedupe belongs in the view layer
 * that understands revisits. Folding it in here would silently discard data
 * the event log exists to preserve.
 */
export async function recordEngagement(args: RecordEngagementArgs) {
  const { profileId, sessionId, strainId, viewId, payload } = args;
  const client = await getPool().connect();

  try {
    await client.query('begin');

    // The insert and the projection update must stay in lockstep: if this is a
    // duplicate view id, the event is dropped *and* the projection must not be
    // incremented. A CTE returning the inserted row makes that atomic and
    // explicit, rather than relying on the caller to know.
    const inserted = await client.query<{ id: string }>(
      `with inserted as (
         insert into events (
           event_id, profile_id, session_id, type, occurred_at,
           strain_id, payload
         ) values (
           coalesce($1::uuid, gen_random_uuid()), $2, $3, 'strain_viewed', now(),
           $4, $5::jsonb
         )
         on conflict (event_id) do nothing
         returning id
       )
       select id from inserted`,
      [
        viewId ?? null,
        profileId,
        sessionId,
        strainId ?? null,
        JSON.stringify(payload ?? {}),
      ]
    );

    const wasInserted = inserted.rows.length > 0;

    if (wasInserted && strainId) {
      const dwell = Math.max(0, Math.round(payload?.dwellMs ?? 0));
      const engaged = dwell >= ENGAGED_DWELL_MS ? 1 : 0;

      await client.query(
        `insert into profile_strain_signals (
           profile_id, strain_id, view_count, engaged_view_count,
           total_dwell_ms, score, last_seen_at
         ) values ($1, $2, 1, $3::integer, $4::bigint, $3::integer * 2 + 0.5, now())
         on conflict (profile_id, strain_id) do update set
           view_count = profile_strain_signals.view_count + 1,
           engaged_view_count =
             profile_strain_signals.engaged_view_count + excluded.engaged_view_count,
           total_dwell_ms =
             profile_strain_signals.total_dwell_ms + excluded.total_dwell_ms,
           score = profile_strain_signals.score + excluded.score,
           last_seen_at = now()`,
        [profileId, strainId, engaged, dwell]
      );
    }

    await client.query('commit');
    return { inserted: wasInserted };
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
