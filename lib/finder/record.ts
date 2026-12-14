import 'server-only';
import type { PoolClient } from 'pg';
import { getPool } from '@/lib/db';
import { FINDER_OPTIONS } from './options';
import type { Criterion } from './scoring';
import { diffCriteria, type ActiveCriterion } from './diff';
import { categoryFor, traitKeysFor, valueDelta } from './affinity';

/**
 * Finder event ingest.
 *
 * The URL carries the whole selection, so the server diffs each Apply against
 * the run's stored criteria and writes one event per change in the same
 * transaction that updates the `finder_criteria` projection. That order is not
 * an implementation detail: per the design decisions, events are the source of
 * truth and projections are derived from them, so a projection write with no
 * corresponding event would be unrebuildable.
 *
 * Engagement data (dwell, scroll, clicks) is deliberately absent. For a finder
 * run the signal is *which traits were chosen*, not how long the user looked at
 * the options.
 */

export interface RecordFinderApplyArgs {
  profileId: string;
  /** Application session id from the session cookie. */
  sessionId: string;
  /** Client-generated idempotency key for this Apply. */
  applyId: string;
  criteria: Criterion[];
}

export interface FinderApplyResult {
  finderSessionId: string | null;
  started: boolean;
  added: number;
  updated: number;
  removed: number;
  reset: boolean;
}

interface SessionRow {
  id: string;
}

type FinderEventType =
  | 'finder_started'
  | 'finder_criterion_added'
  | 'finder_criterion_updated'
  | 'finder_criterion_removed'
  | 'finder_reset';

export async function recordFinderApply(
  args: RecordFinderApplyArgs
): Promise<FinderApplyResult> {
  const { profileId, sessionId, applyId, criteria } = args;
  const client = await getPool().connect();

  try {
    await client.query('begin');

    // Lock the active run for the duration of the diff so two concurrent
    // Applies in the same browser cannot both read the same "previous" state
    // and emit contradictory events. An empty Apply with no run is not a finder
    // use at all, so it must not create one.
    const activeRun = await lockActiveRun(client, sessionId);

    if (!activeRun && criteria.length === 0) {
      await client.query('commit');
      return idle();
    }

    let finderSessionId = activeRun?.id ?? null;
    let started = false;

    if (!finderSessionId) {
      // First Apply of this application session. `finder_started` is emitted
      // here because it is the earliest point the server can observe the user
      // entering the finder; no request corresponds to "opened the finder".
      //
      // `on conflict do nothing` plus a re-select handles the concurrent
      // first-Apply race: the partial unique index lets one insert win, and the
      // loser adopts the winner's run instead of erroring.
      const created = await client.query<SessionRow>(
        `insert into finder_sessions (profile_id, app_session_id, display_order)
         values ($1, $2, $3::jsonb)
         on conflict do nothing
         returning id`,
        [
          profileId,
          sessionId,
          // The order the pills are rendered in, so selection_rank can later be
          // compared against a stable baseline rather than against itself.
          JSON.stringify(Object.keys(FINDER_OPTIONS)),
        ]
      );

      if (created.rows.length > 0) {
        finderSessionId = created.rows[0].id;
        started = true;
      } else {
        const adopted = await lockActiveRun(client, sessionId);
        finderSessionId = adopted?.id ?? null;
      }

      // Another Apply won the race and already emitted `finder_started`.
      if (!finderSessionId) {
        await client.query('commit');
        return idle();
      }
    }

    const previous = await loadActiveCriteria(client, finderSessionId);

    const previousByTrait = new Map(
      previous.map((item) => [item.traitKey, item.values])
    );

    if (started) {
      await insertEvent(client, {
        profileId,
        sessionId,
        finderSessionId,
        type: 'finder_started',
        applyId,
        traitKey: null,
        selectionRank: null,
        payload: { applyId },
      });
    }

    // Applying with nothing selected is how Reset reaches the server. It is not
    // an "update to nothing": it ends the run, so the next Apply starts a fresh
    // one with clean selection ranks.
    const isReset = criteria.length === 0 && previous.length > 0;
    const diff = diffCriteria(previous, criteria);

    const hasWork =
      isReset ||
      diff.added.length > 0 ||
      diff.updated.length > 0 ||
      diff.removed.length > 0;

    if (!hasWork) {
      // Re-applying an unchanged selection: the run still exists, and a repeated
      // submit must not manufacture events. Commit to release the lock.
      await client.query('commit');
      return { ...idle(), finderSessionId, started };
    }

    if (isReset) {
      await client.query(
        `update finder_criteria
            set removed_at = now()
          where session_id = $1
            and removed_at is null`,
        [finderSessionId]
      );

      await client.query(
        `update finder_sessions
            set completed_at = now()
          where id = $1`,
        [finderSessionId]
      );

      await insertEvent(client, {
        profileId,
        sessionId,
        finderSessionId,
        type: 'finder_reset',
        applyId,
        traitKey: null,
        selectionRank: null,
        payload: {
          applyId,
          removed: diff.removed.map((item) => item.traitKey),
        },
      });

      await client.query('commit');
      return {
        finderSessionId,
        started,
        added: 0,
        updated: 0,
        removed: diff.removed.length,
        reset: true,
      };
    }

    for (const change of diff.added) {
      const inserted = await insertEvent(client, {
        profileId,
        sessionId,
        finderSessionId,
        type: 'finder_criterion_added',
        applyId,
        traitKey: change.traitKey,
        selectionRank: change.selectionRank,
        payload: { applyId, values: change.values },
      });

      // Only project when the event was actually new. A retried submit hits the
      // idempotency index and must not double-write the projection.
      if (!inserted) continue;

      await client.query(
        `insert into finder_criteria
           (session_id, trait_key, criterion_values, selection_rank)
         values ($1, $2, $3::jsonb, $4)`,
        [
          finderSessionId,
          change.traitKey,
          JSON.stringify({ values: change.values }),
          change.selectionRank,
        ]
      );

      await applyAffinities(
        client,
        profileId,
        change.traitKey,
        valueDelta([], change.values).added
      );
    }

    for (const change of diff.updated) {
      const inserted = await insertEvent(client, {
        profileId,
        sessionId,
        finderSessionId,
        type: 'finder_criterion_updated',
        applyId,
        traitKey: change.traitKey,
        selectionRank: change.selectionRank,
        payload: { applyId, values: change.values },
      });

      if (!inserted) continue;

      await client.query(
        `update finder_criteria
            set criterion_values = $3::jsonb
          where session_id = $1
            and trait_key = $2
            and removed_at is null`,
        [
          finderSessionId,
          change.traitKey,
          JSON.stringify({ values: change.values }),
        ]
      );

      // Only the values the user just added count. Removing a pill is an edit to
      // the current search, not a retraction of an earlier stated preference.
      const previousValues = previousByTrait.get(change.traitKey) ?? [];

      await applyAffinities(
        client,
        profileId,
        change.traitKey,
        valueDelta(previousValues, change.values).added
      );
    }

    for (const change of diff.removed) {
      const inserted = await insertEvent(client, {
        profileId,
        sessionId,
        finderSessionId,
        type: 'finder_criterion_removed',
        applyId,
        traitKey: change.traitKey,
        selectionRank: null,
        payload: { applyId, values: change.values },
      });

      if (!inserted) continue;

      await client.query(
        `update finder_criteria
            set removed_at = now()
          where session_id = $1
            and trait_key = $2
            and removed_at is null`,
        [finderSessionId, change.traitKey]
      );
    }

    await client.query('commit');

    return {
      finderSessionId,
      started,
      added: diff.added.length,
      updated: diff.updated.length,
      removed: diff.removed.length,
      reset: false,
    };
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

function idle(): FinderApplyResult {
  return {
    finderSessionId: null,
    started: false,
    added: 0,
    updated: 0,
    removed: 0,
    reset: false,
  };
}

/**
 * Records that the user asked for these values.
 *
 * Two projections, because the finder's questions and the catalog's vocabulary
 * do not overlap completely:
 *
 *   - each flavor/effect value becomes a leaf affinity (`flavor:mint`)
 *   - every criterion bumps its category, which is the coarse "smoker asked for
 *     flavors" / "grower asked about height" signal
 *
 * Additive only. A later, better model can weigh recency and negate rejected
 * traits; doing that here would bake a guess into a projection that events
 * cannot currently correct, since removal is demoted to "edited my search".
 */
async function applyAffinities(
  client: PoolClient,
  profileId: string,
  criterionType: string,
  addedValues: string[]
): Promise<void> {
  const category = categoryFor(criterionType);

  if (category) {
    // `exposure_count` is every criterion touched; `selection_count` is only
    // when values were actually chosen. The pair is what distinguishes
    // "looked at grow questions" from "actively filtered on them".
    await client.query(
      `insert into profile_category_priority (
         profile_id, category, exposure_count, selection_count,
         priority_score, first_seen_at, last_seen_at
       ) values ($1, $2, 1, $3::integer, $3::numeric, now(), now())
       on conflict (profile_id, category) do update set
         exposure_count = profile_category_priority.exposure_count + 1,
         selection_count =
           profile_category_priority.selection_count + excluded.selection_count,
         priority_score =
           profile_category_priority.priority_score + excluded.selection_count,
         first_seen_at =
           coalesce(profile_category_priority.first_seen_at, now()),
         last_seen_at = now()`,
      [profileId, category, addedValues.length > 0 ? 1 : 0]
    );
  }

  for (const traitKey of traitKeysFor(criterionType, addedValues)) {
    await client.query(
      `insert into profile_trait_affinities (
         profile_id, trait_key, positive_score, negative_score,
         explicit_count, inferred_score, confidence,
         first_seen_at, last_seen_at
       ) values ($1, $2, 1, 0, 1, 0, 0.5, now(), now())
       on conflict (profile_id, trait_key) do update set
         positive_score = profile_trait_affinities.positive_score + 1,
         explicit_count = profile_trait_affinities.explicit_count + 1,
         confidence = least(
           1,
           (profile_trait_affinities.explicit_count + 1)::numeric / 10
         ),
         first_seen_at =
           coalesce(profile_trait_affinities.first_seen_at, now()),
         last_seen_at = now()`,
      [profileId, traitKey]
    );
  }
}


async function lockActiveRun(
  client: PoolClient,
  sessionId: string
): Promise<SessionRow | null> {
  const result = await client.query<SessionRow>(
    `select id
       from finder_sessions
      where app_session_id = $1
        and completed_at is null
      order by created_at desc
      limit 1
      for update`,
    [sessionId]
  );

  return result.rows[0] ?? null;
}

async function loadActiveCriteria(
  client: PoolClient,
  finderSessionId: string
): Promise<ActiveCriterion[]> {
  const result = await client.query<{
    trait_key: string;
    criterion_values: { values?: string[] };
    selection_rank: number;
  }>(
    `select trait_key, criterion_values, selection_rank
       from finder_criteria
      where session_id = $1
        and removed_at is null
      order by selection_rank`,
    [finderSessionId]
  );

  return result.rows.map((row) => ({
    traitKey: row.trait_key,
    values: row.criterion_values?.values ?? [],
    selectionRank: row.selection_rank,
  }));
}

interface InsertEventArgs {
  profileId: string;
  sessionId: string;
  finderSessionId: string;
  type: FinderEventType;
  applyId: string;
  traitKey: string | null;
  selectionRank: number | null;
  payload: Record<string, unknown>;
}

/**
 * Returns true when the event was inserted, false when it was a duplicate.
 *
 * The unique index on (run, trait, type, applyId) is what makes a re-sent Apply
 * safe; `on conflict do nothing` turns the retry into a no-op rather than an
 * error, so the caller can decide whether the projection still needs writing.
 */
async function insertEvent(
  client: PoolClient,
  args: InsertEventArgs
): Promise<boolean> {
  const inserted = await client.query(
    `with inserted as (
       insert into events (
         profile_id, session_id, finder_session_id, type, occurred_at,
         trait_key, selection_rank, payload
       ) values ($1, $2, $3, $4, now(), $5, $6, $7::jsonb)
       on conflict do nothing
       returning id
     )
     select id from inserted`,
    [
      args.profileId,
      args.sessionId,
      args.finderSessionId,
      args.type,
      args.traitKey,
      args.selectionRank,
      JSON.stringify(args.payload),
    ]
  );

  return inserted.rows.length > 0;
}
