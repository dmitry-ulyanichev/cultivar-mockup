-- Social sign-in (Google / Apple).
--
-- An OAuth identity is a credential attached to a users row, not a separate
-- kind of account. A user who registered with a password can later sign in
-- with a provider that asserts the same verified email; both credentials open
-- the same account.

create table oauth_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null check (provider in ('google', 'apple')),
  provider_account_id text not null,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_account_id)
);

create index oauth_accounts_user_idx on oauth_accounts (user_id);

create trigger oauth_accounts_set_updated_at
  before update on oauth_accounts
  for each row execute function set_updated_at();

-- Short-lived handshake rows. The browser only holds an opaque state value in
-- an httpOnly cookie; the verifier, nonce, and exact redirect_uri stay server
-- side so a callback cannot be replayed or redirected elsewhere.
create table oauth_states (
  id uuid primary key default gen_random_uuid(),
  state_hash text not null unique,
  provider text not null check (provider in ('google', 'apple')),
  code_verifier text not null,
  nonce text not null,
  redirect_uri text not null,
  mode text not null default 'login' check (mode in ('login', 'register')),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);

create index oauth_states_expiry_idx on oauth_states (expires_at);
