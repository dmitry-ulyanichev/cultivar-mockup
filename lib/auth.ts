import 'server-only';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { query } from './db';

/**
 * Account authentication.
 *
 * Deliberately minimal and dependency-free: scrypt for passwords, opaque random
 * tokens for sessions, both from Node's stdlib. No OAuth, no email verification
 * yet — those are separable additions that change this module and nothing else.
 *
 * Two cookies matter and they are not the same thing:
 *
 *   strainyard_profile   anonymous identity; survives login (it is merged or
 *                        claimed, never discarded)
 *   strainyard_auth      proof of being signed in
 *
 * Keeping them separate means signing out returns the user to exactly the
 * anonymous profile they had before, without disturbing event grouping.
 */

const AUTH_COOKIE = 'strainyard_auth';
const SESSION_TTL_DAYS = 30;

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

/**
 * scrypt with a per-password salt. Format: `scrypt$<salt>$<hash>`.
 *
 * The algorithm name is stored so a future migration to argon2 can verify old
 * hashes and upgrade them on next login.
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, expected] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !expected) return false;

  const derived = scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, 'hex');

  if (expectedBuffer.length !== derived.length) return false;
  return timingSafeEqual(derived, expectedBuffer);
}

export interface AuthUser {
  userId: string;
  profileId: string;
  handle: string;
  isAdmin: boolean;
}

/**
 * Resolves the signed-in user, or null.
 *
 * Expiry is enforced in SQL rather than by a cleanup job, so a stale cookie can
 * never authenticate. Returns the *auth session's* profile, not whatever
 * profile cookie the browser currently carries: after a merge the account
 * profile is authoritative, and mixing the two would let a user act as the
 * profile they merged away.
 */
export async function getAuthUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE)?.value;
  if (!token) return null;

  const rows = await query<{
    user_id: string;
    profile_id: string;
    handle: string;
    is_admin: boolean;
  }>(
    `select s.user_id, s.profile_id, u.handle, u.is_admin
       from auth_sessions s
       join users u on u.id = s.user_id
      where s.token_hash = $1
        and s.expires_at > now()`,
    [hashToken(token)]
  );

  const row = rows[0];
  if (!row) return null;

  return {
    userId: row.user_id,
    profileId: row.profile_id,
    handle: row.handle,
    isAdmin: row.is_admin,
  };
}

/**
 * Issues a session token and sets the cookie.
 *
 * Must run in a Server Action or Route Handler: cookie writes are silently
 * ignored during Server Component rendering.
 */
export async function createAuthSession(
  userId: string,
  profileId: string
): Promise<void> {
  const token = randomBytes(32).toString('base64url');

  await query(
    `insert into auth_sessions (user_id, profile_id, token_hash, expires_at)
     values ($1, $2, $3, now() + ($4 || ' days')::interval)`,
    [userId, profileId, hashToken(token), String(SESSION_TTL_DAYS)]
  );

  const cookieStore = await cookies();
  cookieStore.set({
    name: AUTH_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * SESSION_TTL_DAYS,
  });
}

/** Ends the current auth session and clears the cookie. */
export async function destroyAuthSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE)?.value;

  if (token) {
    await query('delete from auth_sessions where token_hash = $1', [
      hashToken(token),
    ]);
  }

  cookieStore.delete(AUTH_COOKIE);
}

export { AUTH_COOKIE };
