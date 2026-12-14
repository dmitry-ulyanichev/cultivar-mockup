import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureProfile, getProfileId } from '@/lib/identity';
import { getOrCreateSession } from '@/lib/session';
import { recordEngagement } from '@/lib/events';
import { rateLimit, sweepRateLimits } from '@/lib/rate-limit';

/**
 * Engagement ingest.
 *
 * One narrow endpoint rather than a generic event sink: a generic sink invites
 * clients to invent event types and shapes the server cannot validate. Add a
 * discriminator per event family as they arrive.
 *
 * The profile is never trusted from the body; it comes from the httpOnly
 * cookie (or the proxy header on the first render).
 */

const engagementSchema = z.object({
  type: z.literal('strain_viewed'),
  /** Null for page-level surfaces that are not about one strain. */
  strainId: z.string().uuid().nullable().optional(),
  viewId: z.string().uuid().optional(),
  dwellMs: z.number().int().min(0).max(3_600_000).optional(),
  maxScrollPct: z.number().int().min(0).max(100).optional(),
  clickCount: z.number().int().min(0).max(500).optional(),
  source: z.string().max(64).optional(),
});

export async function POST(request: Request) {
  const profileId = await getProfileId();

  if (!profileId) {
    return NextResponse.json({ error: 'no_profile' }, { status: 401 });
  }

  sweepRateLimits();
  const limit = rateLimit(`events:${profileId}`, {
    windowMs: 60_000,
    max: 120,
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

  const parsed = engagementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_payload', issues: parsed.error.issues },
      { status: 422 }
    );
  }

  const event = parsed.data;

  await ensureProfile(profileId);
  const session = await getOrCreateSession(profileId, event.source);

  await recordEngagement({
    profileId,
    sessionId: session.id,
    strainId: event.strainId ?? null,
    viewId: event.viewId,
    payload: {
      dwellMs: event.dwellMs,
      maxScrollPct: event.maxScrollPct,
      clickCount: event.clickCount,
      source: event.source,
    },
  });

  // Fire-and-forget: the client does not need a response body.
  return new NextResponse(null, { status: 204 });
}
