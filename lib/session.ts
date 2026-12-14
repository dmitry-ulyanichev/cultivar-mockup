import 'server-only';
import { cookies, headers } from 'next/headers';
import { query } from './db';
import { SESSION_COOKIE, isSecureRequest } from './cookies';

export interface ActiveSession {
  id: string;
  startedAt: Date;
}

/**
 * Returns the current session row, creating one when absent.
 *
 * A session groups events for funnel analysis and is stored server-side; the
 * cookie only carries the id. Creating a session is a write, so this must run
 * in a Server Action or Route Handler — never during Server Component
 * rendering.
 *
 * The cookie is a session cookie (no `maxAge`), so closing the browser ends
 * the grouping without any expiry job.
 */
export async function getOrCreateSession(
  profileId: string,
  entrySurface?: string
): Promise<ActiveSession> {
  const cookieStore = await cookies();
  const existingId = cookieStore.get(SESSION_COOKIE)?.value;

  if (existingId) {
    const rows = await query<{ id: string; started_at: Date }>(
      `select id, started_at
         from sessions
        where id = $1
          and profile_id = $2
          and ended_at is null`,
      [existingId, profileId]
    );
    const found = rows[0];
    if (found) return { id: found.id, startedAt: found.started_at };
  }

  const rows = await query<{ id: string; started_at: Date }>(
    `insert into sessions (profile_id, entry_surface)
     values ($1, $2)
     returning id, started_at`,
    [profileId, entrySurface ?? null]
  );

  const created = rows[0];

  const requestHeaders = await headers();
  const secure = requestHeaders.get('x-forwarded-proto') === 'https';

  cookieStore.set({
    name: SESSION_COOKIE,
    value: created.id,
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
  });

  return { id: created.id, startedAt: created.started_at };
}
