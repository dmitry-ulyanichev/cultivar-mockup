import 'server-only';
import type { PoolClient } from 'pg';
import { getPool, query } from './db';
import { hashPassword, verifyPassword, createAuthSession } from './auth';
import { PROFILE_COOKIE } from './cookies';
import { cookies } from 'next/headers';

/**
 * Registration and login.
 *
 * The interesting part is what happens to the anonymous profile the visitor
 * already had. Per the design decisions, registration is an identity upgrade
 * and login merges the guest profile into the account profile, so drafts and
 * behavioral history collected before signing up are not thrown away.
 *
 * Merging is recorded with `merged_into_profile_id` rather than by deleting the
 * guest row, which keeps historical events attached to the id they were written
 * under.
 */

export type AuthResult =
  | { ok: true; userId: string; profileId: string }
  | { ok: false; error: 'email_taken' | 'handle_taken' | 'invalid_credentials' };

interface UserRow {
  id: string;
  password_hash: string | null;
}

/** The profile the browser currently identifies as, if any. */
async function currentProfileId(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(PROFILE_COOKIE)?.value ?? null;
}

export async function register(input: {
  email: string;
  handle: string;
  password: string;
}): Promise<AuthResult> {
  const client = await getPool().connect();

  try {
    await client.query('begin');

    const existing = await client.query<UserRow>(
      'select id, password_hash from users where lower(email) = lower($1)',
      [input.email]
    );

    if (existing.rows.length > 0) {
      await client.query('rollback');
      return { ok: false, error: 'email_taken' };
    }

    const handleTaken = await client.query(
      'select 1 from users where lower(handle) = lower($1)',
      [input.handle]
    );

    if (handleTaken.rows.length > 0) {
      await client.query('rollback');
      return { ok: false, error: 'handle_taken' };
    }

    const user = await client.query<{ id: string }>(
      `insert into users (email, handle, password_hash)
       values ($1, $2, $3)
       returning id`,
      [input.email, input.handle, hashPassword(input.password)]
    );

    const userId = user.rows[0].id;
    const guestProfileId = await currentProfileId();

    // Claim the guest profile in place when possible: it keeps the profile id
    // stable, so every event already written stays attached to the account.
    let profileId: string;

    if (guestProfileId) {
      // The profile row is created lazily (lib/identity.ts) — a visitor who
      // registered straight from the auth page never touched the database, so
      // the row may not exist yet. Claim creates it in that case; without this
      // the UPDATE would silently match nothing and orphan every draft the
      // guest collected.
      const claimed = await client.query<{ id: string }>(
        `insert into profiles (id, user_id)
         values ($1, $2)
         on conflict (id) do update
           set user_id = excluded.user_id
           where profiles.user_id is null
             and profiles.merged_into_profile_id is null
         returning id`,
        [guestProfileId, userId]
      );

      if (claimed.rows.length > 0) {
        profileId = claimed.rows[0].id;
      } else {
        // The guest profile was already claimed by someone else (shared
        // browser, stale cookie). Fall back to a fresh account profile.
        profileId = (await createAccountProfile(client, userId)).id;
      }
    } else {
      profileId = (await createAccountProfile(client, userId)).id;
    }

    await client.query('commit');
    await createAuthSession(userId, profileId);

    return { ok: true, userId, profileId };
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

async function createAccountProfile(
  client: PoolClient,
  userId: string
): Promise<{ id: string }> {
  const created = await client.query<{ id: string }>(
    `insert into profiles (user_id) values ($1) returning id`,
    [userId]
  );

  return created.rows[0];
}

export async function login(input: {
  email: string;
  password: string;
}): Promise<AuthResult> {
  const users = await query<UserRow>(
    'select id, password_hash from users where lower(email) = lower($1)',
    [input.email]
  );

  const user = users[0];

  // Same failure for unknown email and wrong password: distinguishing them
  // turns the login form into an account-enumeration oracle.
  if (!user || !user.password_hash || !verifyPassword(input.password, user.password_hash)) {
    return { ok: false, error: 'invalid_credentials' };
  }

  const accountProfile = await query<{ id: string }>(
    `select id from profiles
      where user_id = $1 and merged_into_profile_id is null
      limit 1`,
    [user.id]
  );

  let profileId = accountProfile[0]?.id;

  if (!profileId) {
    const created = await query<{ id: string }>(
      'insert into profiles (user_id) values ($1) returning id',
      [user.id]
    );
    profileId = created[0].id;
  }

  const guestProfileId = await currentProfileId();

  // Logging in on a device that has anonymous history: fold it into the
  // account profile rather than orphaning it.
  if (guestProfileId && guestProfileId !== profileId) {
    await mergeGuestProfile(guestProfileId, profileId, user.id);
  }

  await createAuthSession(user.id, profileId);

  return { ok: true, userId: user.id, profileId };
}

/**
 * Points the guest profile at the account profile.
 *
 * Behavioral rows (events, drafts) keep their original profile id and are read
 * through the merge chain; fact rows the guest could not have created (opinions
 * require an account) do not exist yet, so only drafts need moving.
 */
async function mergeGuestProfile(
  guestProfileId: string,
  accountProfileId: string,
  userId: string
): Promise<void> {
  const client = await getPool().connect();

  try {
    await client.query('begin');

    const guest = await client.query<{ id: string; user_id: string | null }>(
      'select id, user_id from profiles where id = $1',
      [guestProfileId]
    );

    const row = guest.rows[0];

    // Never merge a profile that belongs to another account.
    if (!row || row.user_id !== null) {
      await client.query('rollback');
      return;
    }

    // Drafts are keyed (profile, strain), so a collision is possible when the
    // account already has a draft for the same strain. The account's row wins:
    // it is the one the user is about to review from.
    await client.query(
      `update finder_drafts d
          set profile_id = $1
        where d.profile_id = $2
          and not exists (
            select 1 from finder_drafts existing
             where existing.profile_id = $1
               and existing.strain_id = d.strain_id
          )`,
      [accountProfileId, guestProfileId]
    );

    await client.query(
      'update profiles set merged_into_profile_id = $1 where id = $2',
      [accountProfileId, guestProfileId]
    );

    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
