import 'server-only';
import { getPool } from '@/lib/db';

/**
 * Human approval of reviews.
 *
 * The AI step can reject on its own but can never approve, so this is the only
 * code path that makes a review public. Approval stamps `approved_at` (which the
 * public read orders by), records a human decision, and resolves the queue row.
 */

export async function approveReview(
  opinionId: string,
  reviewerUserId: string
): Promise<boolean> {
  return decide(opinionId, reviewerUserId, 'approve');
}

export async function rejectReview(
  opinionId: string,
  reviewerUserId: string
): Promise<boolean> {
  return decide(opinionId, reviewerUserId, 'reject');
}

async function decide(
  opinionId: string,
  reviewerUserId: string,
  outcome: 'approve' | 'reject'
): Promise<boolean> {
  const client = await getPool().connect();

  try {
    await client.query('begin');

    // Only a pending review can be decided. Re-approving an approved review
    // would rewrite `approved_at` and jump it to the top of the public list.
    const opinion = await client.query<{ id: string; version: number }>(
      `select id, version from strain_opinions
        where id = $1 and status = 'pending' and deleted_at is null
        for update`,
      [opinionId]
    );

    if (opinion.rows.length === 0) {
      await client.query('rollback');
      return false;
    }

    const version = opinion.rows[0].version;

    await client.query(
      `update strain_opinions
          set status = $2::content_status,
              approved_at = case when $2::text = 'approved' then now() else approved_at end
        where id = $1`,
      [opinionId, outcome === 'approve' ? 'approved' : 'rejected']
    );

    await client.query(
      `insert into moderation_decisions (
         target_type, target_id, content_version, trust_level_at_submission,
         decision, decision_source, reviewer_user_id
       ) values ('opinion', $1, $2, 'new', $3, 'human', $4)`,
      [opinionId, version, outcome, reviewerUserId]
    );

    await client.query(
      `update moderation_queue
          set status = 'completed', completed_at = now(), assigned_to = $2
        where target_type = 'opinion'
          and target_id = $1
          and status in ('pending', 'claimed')`,
      [opinionId, reviewerUserId]
    );

    await client.query('commit');
    return true;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
