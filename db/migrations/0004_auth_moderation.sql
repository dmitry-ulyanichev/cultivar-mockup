-- Accounts and the moderation path for reviews.
--
-- Registration is an identity *upgrade*, not the start of data collection: the
-- existing anonymous profile gains a `user_id`. Login on a device that already
-- has an anonymous profile merges that profile into the account profile, so
-- drafts collected as a guest survive the transition.

alter table users
  add column password_hash text,
  add column is_admin boolean not null default false;

-- Application sessions (the `sessions` table) group events. They are not
-- credentials: a session cookie is not proof of identity. Login state gets its
-- own table so signing out never destroys event grouping and vice versa.
create table auth_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  -- Only the hash is stored, so a database leak does not hand out live tokens.
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at > created_at)
);

create index auth_sessions_user_idx on auth_sessions (user_id, created_at desc);
create index auth_sessions_expiry_idx on auth_sessions (expires_at);

-- The moderation pipeline needs policy rows to reference. One initial policy is
-- enough to exercise the shape: new users always get pre-publication human
-- review, and every submission runs the AI check first.
insert into moderation_policies (
  version, content_type, trust_level, ai_required, pre_publish_human
) values
  (1, 'text', 'new', true, true),
  (1, 'text', 'trusted', true, false)
on conflict (version, content_type, trust_level) do nothing;
