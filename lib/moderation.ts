import 'server-only';

/**
 * Content moderation — the only place a submission becomes publishable.
 *
 * The AI step is a placeholder: no provider is wired up yet, so it approves
 * everything and records that it did so. That is deliberately *not* the same as
 * skipping moderation. The policy row, the decision row, and the "human must
 * approve" hold are all real, so when a provider is added only `reviewWithAi`
 * changes — the pipeline's shape does not.
 *
 * See docs/decisions.md §8: AI runs on all UGC, always; humans decide edge
 * cases; trust changes how much human review happens, not whether any does.
 */

export interface ModerationVerdict {
  /** What the AI step concluded. */
  outcome: 'approve' | 'reject' | 'hold';
  /** 0..1 confidence, or null when no model ran. */
  score: number | null;
  /** Opaque record for audit; shape belongs to the provider. */
  raw: Record<string, unknown>;
  /** Human-readable reason shown to the author on rejection. */
  reason: string | null;
}

/**
 * Placeholder AI moderation.
 *
 * Returns `approve` for anything non-empty and `reject` only for content that is
 * obviously not a review. When a real provider lands, replace the body; the
 * caller already handles all three outcomes.
 */
export async function reviewWithAi(input: {
  body: string | null;
  rating: number | null;
}): Promise<ModerationVerdict> {
  const text = (input.body ?? '').trim();

  if (text.length === 0 && input.rating === null) {
    return {
      outcome: 'reject',
      score: 1,
      raw: { placeholder: true, rule: 'empty_submission' },
      reason: 'A review needs a rating or some written detail.',
    };
  }

  if (text.length > 0 && text.length < 10) {
    return {
      outcome: 'reject',
      score: 0.6,
      raw: { placeholder: true, rule: 'too_short' },
      reason: 'Please write at least a few words about your experience.',
    };
  }

  return {
    outcome: 'approve',
    score: null,
    raw: { placeholder: true, rule: 'default_approve' },
    reason: null,
  };
}
