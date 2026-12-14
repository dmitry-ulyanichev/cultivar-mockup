import 'server-only';
import { cookies, headers } from 'next/headers';
import { query } from './db';
import { PROFILE_COOKIE, PROFILE_HEADER, isUuid } from './cookies';

/**
 * Resolves the current profile id, preferring the request header set by
 * proxy.ts so the very first render sees the newly minted cookie.
 *
 * Returns null when no valid id is present. Callers treat null as "anonymous,
 * not yet known".
 */
export async function getProfileId(): Promise<string | null> {
  const requestHeaders = await headers();
  const fromHeader = requestHeaders.get(PROFILE_HEADER);
  if (isUuid(fromHeader)) return fromHeader;

  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(PROFILE_COOKIE)?.value;
  if (isUuid(fromCookie)) return fromCookie;

  return null;
}

/**
 * Ensures a profile row exists for the id.
 *
 * Idempotent: concurrent first requests both insert, one wins.
 * `last_seen_at` is refreshed at most hourly so routine traffic does not turn
 * every page view into a write.
 */
export async function ensureProfile(profileId: string): Promise<string> {
  await query(
    `insert into profiles (id, last_seen_at)
     values ($1, now())
     on conflict (id) do update
       set last_seen_at = now()
       where profiles.last_seen_at is null
          or profiles.last_seen_at < now() - interval '1 hour'`,
    [profileId]
  );

  return profileId;
}

/**
 * Convenience for write paths: resolve the profile and make sure it exists.
 * Returns null for requests without a valid identity.
 */
export async function resolveProfile(): Promise<string | null> {
  const profileId = await getProfileId();
  if (!profileId) return null;
  return ensureProfile(profileId);
}
