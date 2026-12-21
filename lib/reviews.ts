import 'server-only';
import type { PoolClient } from 'pg';
import { getPool, query } from '@/lib/db';
import { getAuthUser, type AuthUser } from '@/lib/auth';
import { reviewWithAi } from '@/lib/moderation';
import { FINDER_OPTIONS } from '@/lib/finder/options';
import { captionFromFilename, MEDIA_LIMITS } from '@/lib/media-upload';
import { deleteMediaFile } from '@/lib/media-storage';

/**
 * Review submission and the promotion of finder drafts.
 *
 * A review starts life as a `strain_opinions` row in `pending` status. It only
 * becomes visible when a human approves it; the AI step can reject outright but
 * can never approve on its own. That asymmetry is the point of the pipeline.
 *
 * Drafts are separate data that prefill the form. They are promoted — copied
 * into the opinion and marked as promoted — on submission, never before, so a
 * guess at a guest's preferences cannot leak into strain averages.
 */

export interface ReviewDraft {
  sativaPerceivedPct: number | null;
  likedTraits: string[];
  dislikedTraits: string[];
}

export type ReviewEnvironment = 'indoor' | 'outdoor' | 'greenhouse';
export type ReviewDifficulty = 'easy' | 'medium' | 'hard';
export type ReviewOdor = 'low' | 'medium' | 'high';

export interface ReviewInput {
  breederSlug: string;
  strainSlug: string;
  rating: number | null;
  body: string | null;
  sativaPerceivedPct: number | null;
  likedTraits: string[];
  dislikedTraits: string[];
  environment: ReviewEnvironment | null;
  growDifficulty: ReviewDifficulty | null;
  odorLevel: ReviewOdor | null;
  durationWeeks: number | null;
  yieldGPlant: number | null;
  matureHeightCm: number | null;
  /** Staged upload ids plus any still-selected media from a rejected review. */
  mediaIds: string[];
}

export type SubmitResult =
  | { ok: true; opinionId: string; status: 'pending' | 'rejected'; reason: string | null }
  | { ok: false; error: 'unauthenticated' | 'not_found' | 'already_reviewed' };

/** Traits the catalog knows about, so free text cannot become a trait key. */
async function validTraitKeys(keys: string[]): Promise<Set<string>> {
  if (keys.length === 0) return new Set();

  const rows = await query<{ trait_key: string }>(
    `select distinct trait_key from strain_traits where trait_key = any($1)`,
    [keys]
  );

  const valid = new Set(rows.map((row) => row.trait_key));

  // Flavor and effect answers come from the fixed finder vocabulary even when
  // a particular strain's catalog row has no weight for that note yet.
  const known = [
    ...FINDER_OPTIONS.flavor.values.map((value) => `flavor:${value.value}`),
    ...FINDER_OPTIONS.effects.values.map((value) => `effect:${value.value}`),
  ];
  for (const key of keys) {
    if (known.includes(key)) valid.add(key);
  }

  return valid;
}

/**
 * Existing draft for this user and strain, used to prefill the form.
 *
 * Reads through the merge chain: a guest who registered keeps the drafts that
 * were written under the pre-merge profile id.
 */
export async function getReviewDraft(
  user: AuthUser,
  strainId: string
): Promise<ReviewDraft | null> {
  const drafts = await query<{
    id: string;
    sativa_perceived_pct: number | null;
  }>(
    `select id, sativa_perceived_pct
       from finder_drafts
      where profile_id = $1
        and strain_id = $2
        and promoted_opinion_id is null
      limit 1`,
    [user.profileId, strainId]
  );

  const draft = drafts[0];
  if (!draft) return null;

  const traits = await query<{ trait_key: string; sentiment: string }>(
    `select trait_key, sentiment
       from finder_draft_traits
      where draft_id = $1`,
    [draft.id]
  );

  return {
    sativaPerceivedPct: draft.sativa_perceived_pct,
    likedTraits: traits
      .filter((trait) => trait.sentiment === 'liked')
      .map((trait) => trait.trait_key),
    dislikedTraits: traits
      .filter((trait) => trait.sentiment === 'disliked')
      .map((trait) => trait.trait_key),
  };
}

export interface OwnReviewMedia {
  id: string;
  type: 'photo' | 'video';
  url: string;
  caption: string | null;
  stage: string | null;
  durationSeconds: number | null;
}

export interface OwnReview {
  id: string;
  status: string;
  rating: number | null;
  body: string | null;
  sativaPerceivedPct: number | null;
  likedTraits: string[];
  rejectionReason: string | null;
  environment: ReviewEnvironment | null;
  growDifficulty: ReviewDifficulty | null;
  odorLevel: ReviewOdor | null;
  durationWeeks: number | null;
  yieldGPlant: number | null;
  matureHeightCm: number | null;
  createdAt: string;
  media: OwnReviewMedia[];
}

/**
 * The signed-in user's own review of this strain, whatever its status.
 *
 * A rejected review must be revisable. Without this the form comes back blank
 * and the user retypes everything, or concludes they cannot try again at all.
 */
export async function getOwnReview(
  user: AuthUser,
  strainId: string
): Promise<OwnReview | null> {
  const rows = await query<{
    id: string;
    status: string;
    rating: string | null;
    body: string | null;
    sativa_perceived_pct: number | null;
    ai_verdict: { reason?: string } | null;
    environment: ReviewEnvironment | null;
    grow_difficulty: ReviewDifficulty | null;
    odor_level: ReviewOdor | null;
    cycle_days: number | null;
    flower_days: number | null;
    yield_g_per_plant: string | null;
    mature_height_cm: string | null;
    created_at: Date;
    seed_type: string | null;
  }>(
    `select o.id, o.status, o.rating, o.body, o.sativa_perceived_pct,
            o.ai_verdict, o.environment, o.grow_difficulty, o.odor_level,
            o.cycle_days, o.flower_days, o.yield_g_per_plant,
            o.mature_height_cm, o.created_at, s.seed_type
       from strain_opinions o
       join strains s on s.id = o.strain_id
      where o.profile_id = $1
        and o.strain_id = $2
        and o.deleted_at is null
      limit 1`,
    [user.profileId, strainId]
  );

  const row = rows[0];
  if (!row) return null;

  const [traits, media] = await Promise.all([
    query<{ trait_key: string }>(
      `select trait_key from opinion_traits
        where opinion_id = $1 and sentiment = 'liked'`,
      [row.id]
    ),
    query<{
      id: string;
      type: string;
      url: string;
      caption: string | null;
      stage: string | null;
      duration_seconds: string | null;
    }>(
      `select id, type, url, caption, stage, duration_seconds
         from opinion_media
        where opinion_id = $1
          and deleted_at is null
        order by created_at asc`,
      [row.id]
    ),
  ]);

  const durationDays =
    row.seed_type === 'Autoflower' ? row.cycle_days : row.flower_days;

  return {
    id: row.id,
    status: row.status,
    rating: row.rating === null ? null : Number(row.rating),
    body: row.body,
    sativaPerceivedPct: row.sativa_perceived_pct,
    likedTraits: traits.map((trait) => trait.trait_key),
    rejectionReason: row.ai_verdict?.reason ?? null,
    environment: row.environment,
    growDifficulty: row.grow_difficulty,
    odorLevel: row.odor_level,
    durationWeeks:
      durationDays === null ? null : Math.round((durationDays / 7) * 10) / 10,
    yieldGPlant: row.yield_g_per_plant === null ? null : Number(row.yield_g_per_plant),
    matureHeightCm: row.mature_height_cm === null ? null : Number(row.mature_height_cm),
    createdAt: row.created_at.toISOString(),
    media: media.map((item) => ({
      id: item.id,
      type: item.type === 'image' ? 'photo' : 'video',
      url: item.url,
      caption: item.caption,
      stage: item.stage,
      durationSeconds:
        item.duration_seconds === null ? null : Number(item.duration_seconds),
    })),
  };
}

export async function submitReview(input: ReviewInput): Promise<SubmitResult> {
  const user = await getAuthUser();
  if (!user) return { ok: false, error: 'unauthenticated' };

  const strains = await query<{ id: string; seed_type: string | null }>(
    `select s.id, s.seed_type
       from strains s
       join breeders b on b.id = s.breeder_id
      where b.slug = $1 and s.slug = $2`,
    [input.breederSlug, input.strainSlug]
  );

  const strainId = strains[0]?.id;
  if (!strainId) return { ok: false, error: 'not_found' };

  // Duration is stored on the clock that matches the strain's seed type:
  // seed-to-harvest days for autoflowers, flowering days for photoperiods.
  const durationDays =
    input.durationWeeks === null
      ? null
      : Math.max(1, Math.round(input.durationWeeks * 7));
  const cycleDays = strains[0].seed_type === 'Autoflower' ? durationDays : null;
  const flowerDays = strains[0].seed_type === 'Autoflower' ? null : durationDays;

  const existing = await query<{ id: string; status: string }>(
    `select id, status from strain_opinions
      where profile_id = $1 and strain_id = $2 and deleted_at is null
      limit 1`,
    [user.profileId, strainId]
  );

  const prior = existing[0];

  // A rejected review is not a verdict on the person; it is a request to try
  // again. Treat the retry as an edit of the same row: the unique index makes a
  // second row impossible, and refusing outright would lock the user out of the
  // strain forever.
  if (prior && prior.status !== 'rejected') {
    return { ok: false, error: 'already_reviewed' };
  }

  const verdict = await reviewWithAi({
    body: input.body,
    rating: input.rating,
  });

  // A rejected submission is still stored, in `rejected` status, so the author
  // can be shown why and the decision is auditable. It is simply never visible
  // to anyone else.
  const status = verdict.outcome === 'reject' ? 'rejected' : 'pending';

  const client = await getPool().connect();
  const droppedStorageKeys: string[] = [];

  try {
    await client.query('begin');

    let opinionId: string;
    let contentVersion: number;

    if (prior) {
      // Resubmission after rejection: update in place and bump the version, so
      // the moderation history records that this is a revision rather than a
      // fresh claim about the strain.
      const updated = await client.query<{ id: string; version: number }>(
        `update strain_opinions
            set status = $2,
                rating = $3,
                body = $4,
                sativa_perceived_pct = $5,
                environment = $6,
                grow_difficulty = $7,
                odor_level = $8,
                cycle_days = $9,
                flower_days = $10,
                yield_g_per_plant = $11,
                mature_height_cm = $12,
                version = version + 1,
                ai_verdict = null
          where id = $1
          returning id, version`,
        [
          prior.id,
          status,
          input.rating,
          input.body,
          input.sativaPerceivedPct,
          input.environment,
          input.growDifficulty,
          input.odorLevel,
          cycleDays,
          flowerDays,
          input.yieldGPlant,
          input.matureHeightCm,
        ]
      );

      opinionId = updated.rows[0].id;
      contentVersion = updated.rows[0].version;

      // Traits are replaced, not merged: a resubmission is the author's current
      // answer, and stale likes from the rejected attempt would otherwise linger.
      await client.query('delete from opinion_traits where opinion_id = $1', [
        opinionId,
      ]);
    } else {
      const opinion = await client.query<{ id: string }>(
        `insert into strain_opinions (
           strain_id, profile_id, user_id, origin, status, rating, body,
           sativa_perceived_pct, environment, grow_difficulty, odor_level,
           cycle_days, flower_days, yield_g_per_plant, mature_height_cm
         ) values ($1, $2, $3, 'user', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         returning id`,
        [
          strainId,
          user.profileId,
          user.userId,
          status,
          input.rating,
          input.body,
          input.sativaPerceivedPct,
          input.environment,
          input.growDifficulty,
          input.odorLevel,
          cycleDays,
          flowerDays,
          input.yieldGPlant,
          input.matureHeightCm,
        ]
      );

      opinionId = opinion.rows[0].id;
      contentVersion = 1;
    }

    // Media: staged uploads are promoted with the same id so their public URL
    // (`/api/media/<id>`) stays valid before and after submission. On a
    // rejected-review retry, previously attached media may be kept or dropped.
    const mediaIds = Array.from(new Set(input.mediaIds))
      .filter((id) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          id
        )
      )
      .slice(0, MEDIA_LIMITS.maxFiles);

    const staged = mediaIds.length
      ? (
          await client.query<{
            id: string;
            type: string;
            mime_type: string;
            storage_key: string;
            original_name: string | null;
          }>(
            `select id, type, mime_type, storage_key, original_name
               from review_media_uploads
              where id = any($1::uuid[])
                and profile_id = $2
              for update`,
            [mediaIds, user.profileId]
          )
        ).rows
      : [];

    if (prior) {
      const priorMedia = await client.query<{ id: string }>(
        `select id from opinion_media
          where opinion_id = $1 and deleted_at is null`,
        [opinionId]
      );
      const priorIds = new Set(priorMedia.rows.map((row) => row.id));
      const keepExistingIds = mediaIds.filter((id) => priorIds.has(id));

      const removed = await client.query<{ storage_key: string | null }>(
        `delete from opinion_media
          where opinion_id = $1
            and deleted_at is null
            and not (id = any($2::uuid[]))
          returning storage_key`,
        [opinionId, keepExistingIds]
      );
      for (const row of removed.rows) {
        if (row.storage_key) droppedStorageKeys.push(row.storage_key);
      }

      if (keepExistingIds.length > 0) {
        await client.query(
          `update opinion_media
              set status = 'pending', ai_verdict = null
            where opinion_id = $1
              and id = any($2::uuid[])`,
          [opinionId, keepExistingIds]
        );
      }
    }

    for (const upload of staged) {
      await client.query(
        `insert into opinion_media (
           id, opinion_id, type, url, poster_url, caption, stage,
           duration_seconds, status, storage_key, mime_type
         ) values ($1, $2, $3::media_type, $4, null, $5, null, null, 'pending', $6, $7)`,
        [
          upload.id,
          opinionId,
          upload.type,
          `/api/media/${upload.id}`,
          upload.original_name ? captionFromFilename(upload.original_name) : null,
          upload.storage_key,
          upload.mime_type,
        ]
      );
    }

    if (staged.length > 0) {
      await client.query(
        `delete from review_media_uploads
          where id = any($1::uuid[])
            and profile_id = $2`,
        [staged.map((row) => row.id), user.profileId]
      );
    }

    const valid = await validTraitKeys([
      ...input.likedTraits,
      ...input.dislikedTraits,
    ]);

    // Trait keys are canonical and language-neutral; anything the catalog does
    // not know is dropped rather than stored as free text.
    for (const [sentiment, keys] of [
      ['liked', input.likedTraits],
      ['disliked', input.dislikedTraits],
    ] as const) {
      for (const key of keys) {
        if (!valid.has(key)) continue;
        await client.query(
          `insert into opinion_traits (opinion_id, trait_key, sentiment)
           values ($1, $2, $3)
           on conflict do nothing`,
          [opinionId, key, sentiment]
        );
      }
    }

    await recordDecision(client, {
      opinionId,
      contentVersion,
      verdict,
      trustLevel: 'new',
      status,
    });

    // Promote the draft in the same transaction: the answers moved into the
    // opinion, so keeping the draft would double-count them on the next edit.
    await client.query(
      `update finder_drafts
          set promoted_opinion_id = $1
        where profile_id = $2
          and strain_id = $3
          and promoted_opinion_id is null`,
      [opinionId, user.profileId, strainId]
    );

    await client.query('commit');

    await Promise.all(
      droppedStorageKeys.map((key) => deleteMediaFile(key).catch(() => {}))
    );

    return {
      ok: true,
      opinionId,
      status: status === 'rejected' ? 'rejected' : 'pending',
      reason: verdict.reason,
    };
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Records the moderation decision and, when a human must look at it, queues it.
 *
 * `policy_id` points at the seeded policy for the author's trust level. New
 * users get pre-publication human review, so an accepted-but-unapproved review
 * lands in the queue and notifies admins.
 */
async function recordDecision(
  client: PoolClient,
  args: {
    opinionId: string;
    contentVersion: number;
    verdict: Awaited<ReturnType<typeof reviewWithAi>>;
    trustLevel: 'new' | 'trusted';
    status: string;
  }
): Promise<void> {
  const policy = await client.query<{ id: string }>(
    `select id from moderation_policies
      where version = 1 and content_type = 'text' and trust_level = $1
      limit 1`,
    [args.trustLevel]
  );

  const decision = await client.query<{ id: string }>(
    `insert into moderation_decisions (
       target_type, target_id, content_version, policy_id,
       trust_level_at_submission, ai_verdict, ai_score, decision, decision_source
     ) values ('opinion', $1, $2, $3, $4, $5::jsonb, $6, $7, 'ai_auto')
     returning id`,
    [
      args.opinionId,
      args.contentVersion,
      policy.rows[0]?.id ?? null,
      args.trustLevel,
      JSON.stringify(args.verdict.raw),
      args.verdict.score,
      args.verdict.outcome,
    ]
  );

  if (args.verdict.outcome === 'approve') {
    await client.query(
      `insert into moderation_queue (target_type, target_id, decision_id, reason)
       values ('opinion', $1, $2, 'ai_accepted_awaiting_human')`,
      [args.opinionId, decision.rows[0].id]
    );

    await notifyAdmins(client, args.opinionId);
  } else if (args.verdict.outcome === 'reject') {
    // Tell the author why, in their notifications rather than only in the
    // response that disappears on reload. The reason is also copied onto the
    // opinion so the account page can explain a rejection without joining.
    if (args.verdict.reason) {
      await client.query(
        `update strain_opinions
            set ai_verdict = coalesce(ai_verdict, '{}'::jsonb)
                            || jsonb_build_object('reason', $2::text)
          where id = $1`,
        [args.opinionId, args.verdict.reason]
      );
    }

    await client.query(
      `insert into notifications (recipient_profile_id, type, opinion_id, payload, dedupe_key)
       select o.profile_id, 'review_rejected', o.id,
              jsonb_build_object(
                'opinionId', o.id,
                'reason', coalesce($2::text, 'This review could not be accepted.')
              ),
              'review_rejected:' || o.id::text || ':' || o.version::text
         from strain_opinions o
        where o.id = $1
          and o.profile_id is not null
       on conflict (dedupe_key) do nothing`,
      [args.opinionId, args.verdict.reason]
    );
  }
}

/**
 * Fans a notification out to every admin.
 *
 * Placeholder for the notification system: rows are written so the data model is
 * exercised, but nothing reads them yet. `dedupe_key` keeps a re-queued review
 * from spamming the same admin twice.
 */
async function notifyAdmins(
  client: PoolClient,
  opinionId: string
): Promise<void> {
  await client.query(
    `insert into notifications (recipient_profile_id, type, opinion_id, payload, dedupe_key)
     select p.id, 'review_awaiting_approval', $1::uuid,
            jsonb_build_object('opinionId', $1::uuid),
            'review:' || $1::text || ':' || p.id::text
       from profiles p
       join users u on u.id = p.user_id
      where u.is_admin
        and p.merged_into_profile_id is null
     on conflict (dedupe_key) do nothing`,
    [opinionId]
  );
}
