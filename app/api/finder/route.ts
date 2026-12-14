import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureProfile, getProfileId } from '@/lib/identity';
import { getOrCreateSession } from '@/lib/session';
import { rateLimit, sweepRateLimits } from '@/lib/rate-limit';
import { parseCriteria } from '@/lib/finder/options';
import { recordFinderApply } from '@/lib/finder/record';

/**
 * Finder criteria ingest.
 *
 * A separate endpoint from /api/events on purpose: the two write different
 * families with different shapes. Engagement is a beacon that may never arrive
 * (page close); a finder Apply is a deliberate user action whose result the UI
 * waits on. Sharing one schema would make both worse.
 *
 * The body carries the full selected set, mirroring the URL. Turning that into
 * added/updated/removed events happens server-side against the run's stored
 * criteria, so the client never has to know what it previously sent.
 */

const finderApplySchema = z.object({
  type: z.literal('finder_apply'),
  /** Idempotency key so a retried submit cannot duplicate events. */
  applyId: z.string().uuid(),
  /**
   * Strain the user named as a starting point. It makes the run a reference
   * run, which also creates an opinion draft from the selected traits.
   */
  referenceStrainId: z.string().uuid().nullable().optional(),
  criteria: z
    .array(
      z.object({
        type: z.string().max(48),
        values: z.array(z.string().max(64)).max(32),
      })
    )
    .max(32),
});

export async function POST(request: Request) {
  const profileId = await getProfileId();

  if (!profileId) {
    return NextResponse.json({ error: 'no_profile' }, { status: 401 });
  }

  sweepRateLimits();
  const limit = rateLimit(`finder:${profileId}`, {
    windowMs: 60_000,
    max: 60,
  });

  if (!limit.ok) {
    return NextResponse.json(
      { error: 'rate_limited' },
      {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = finderApplySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_payload', issues: parsed.error.issues },
      { status: 422 }
    );
  }

  const event = parsed.data;

  // Reuse the finder's own parser so the endpoint accepts exactly the trait keys
  // and values the scorer accepts. Unknown or stale values are dropped here,
  // never stored as events.
  const criteria = parseCriteria(
    Object.fromEntries(
      event.criteria.map((criterion) => [criterion.type, criterion.values.join(',')])
    )
  );

  await ensureProfile(profileId);
  const session = await getOrCreateSession(profileId, 'finder');

  const result = await recordFinderApply({
    profileId,
    sessionId: session.id,
    applyId: event.applyId,
    criteria,
    referenceStrainId: event.referenceStrainId ?? null,
  });

  return NextResponse.json(result, { status: 200 });
}
