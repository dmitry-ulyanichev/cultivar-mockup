import 'server-only';
import type { PoolClient } from 'pg';
import { getPool, query } from './db';
import { hashPassword, verifyPassword, createAuthSession } from './auth';
import { PROFILE_COOKIE } from './cookies';
import { cookies } from 'next/headers';
import { deriveHandleBase, handleCandidate } from './oauth-handle';
import type { OAuthProvider } from './oauth';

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
    const claimedId = await claimGuestProfile(client, userId, guestProfileId);
    const profileId =
      claimedId ?? (await createAccountProfile(client, userId)).id;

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

/**
 * Claims the browser's anonymous profile for a brand-new account, creating
 * the row if the guest never touched the database. Returns null when the
 * profile is already owned elsewhere (shared browser, stale cookie).
 */
async function claimGuestProfile(
  client: PoolClient,
  userId: string,
  guestProfileId: string | null
): Promise<string | null> {
  if (!guestProfileId) return null;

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

  return claimed.rows[0]?.id ?? null;
}

export type OAuthLoginResult =
  | { ok: true; userId: string; profileId: string }
  | { ok: false; error: 'email_unavailable' | 'account_exists' };

async function linkOAuthAccount(
  client: PoolClient,
  input: {
    provider: OAuthProvider;
    providerAccountId: string;
    email: string;
  },
  userId: string
): Promise<void> {
  await client.query(
    `insert into oauth_accounts (user_id, provider, provider_account_id, email)
     values ($1, $2, $3, $4)
     on conflict (provider, provider_account_id) do update
       set email = excluded.email`,
    [userId, input.provider, input.providerAccountId, input.email]
  );
}

/**
 * Finds or creates the account behind a verified provider identity.
 *
 * Existing OAuth-only accounts (no password) with the same verified email can
 * be linked across providers. A password account is not auto-linked: the app
 * has no email verification, so an unverified password registration could
 * otherwise be pre-hijacked by whoever registered the address first.
 *
 * Handles are derived from the provider name or email local part because
 * social sign-up has no handle field; collisions get a numeric suffix.
 */
async function resolveOAuthUser(
  client: PoolClient,
  input: {
    provider: OAuthProvider;
    providerAccountId: string;
    email: string;
    displayName: string | null;
  }
): Promise<{ userId: string; created: boolean } | { accountExists: true }> {
  const linked = await client.query<{ user_id: string }>(
    `select user_id from oauth_accounts
      where provider = $1 and provider_account_id = $2`,
    [input.provider, input.providerAccountId]
  );

  if (linked.rows[0]) {
    const userId = linked.rows[0].user_id;
    await linkOAuthAccount(client, input, userId);
    return { userId, created: false };
  }

  const byEmail = await client.query<{
    id: string;
    password_hash: string | null;
  }>(
    `select id, password_hash from users where lower(email) = lower($1) limit 1`,
    [input.email]
  );

  if (byEmail.rows[0]) {
    if (byEmail.rows[0].password_hash !== null) {
      return { accountExists: true };
    }
    const userId = byEmail.rows[0].id;
    await linkOAuthAccount(client, input, userId);
    return { userId, created: false };
  }

  const base = deriveHandleBase({
    email: input.email,
    displayName: input.displayName,
  });

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = handleCandidate(base, attempt);

    // `on conflict do nothing` covers both email and handle races without
    // aborting the transaction, so we can inspect which one collided.
    const inserted = await client.query<{ id: string }>(
      `insert into users (email, handle)
       values ($1, $2)
       on conflict do nothing
       returning id`,
      [input.email, candidate]
    );

    if (inserted.rows[0]) {
      const userId = inserted.rows[0].id;
      await linkOAuthAccount(client, input, userId);
      return { userId, created: true };
    }

    const racedByEmail = await client.query<{
      id: string;
      password_hash: string | null;
    }>(
      `select id, password_hash from users where lower(email) = lower($1) limit 1`,
      [input.email]
    );

    if (racedByEmail.rows[0]) {
      if (racedByEmail.rows[0].password_hash !== null) {
        return { accountExists: true };
      }
      const userId = racedByEmail.rows[0].id;
      await linkOAuthAccount(client, input, userId);
      return { userId, created: false };
    }
  }

  throw new Error('oauth_handle_allocation_failed');
}

export async function loginWithOAuth(input: {
  provider: OAuthProvider;
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
}): Promise<OAuthLoginResult> {
  const email = input.email.trim();
  if (!input.emailVerified || !email) {
    return { ok: false, error: 'email_unavailable' };
  }

  const client = await getPool().connect();
  const guestProfileId = await currentProfileId();
  let userId: string;
  let created: boolean;
  let profileId: string;

  try {
    await client.query('begin');

    const resolved = await resolveOAuthUser(client, { ...input, email });
    if ('accountExists' in resolved) {
      await client.query('rollback');
      return { ok: false, error: 'account_exists' };
    }
    userId = resolved.userId;
    created = resolved.created;

    if (created) {
      const claimedId = await claimGuestProfile(client, userId, guestProfileId);
      profileId =
        claimedId ?? (await createAccountProfile(client, userId)).id;
    } else {
      const accountProfile = await client.query<{ id: string }>(
        `select id from profiles
          where user_id = $1 and merged_into_profile_id is null
          limit 1`,
        [userId]
      );

      profileId =
        accountProfile.rows[0]?.id ??
        (await createAccountProfile(client, userId)).id;
    }

    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }

  // An existing account signing in on a guest browser folds the guest
  // history in, same as password login.
  if (!created && guestProfileId && guestProfileId !== profileId) {
    await mergeGuestProfile(guestProfileId, profileId, userId);
  }

  await createAuthSession(userId, profileId);

  return { ok: true, userId, profileId };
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
