-- Cultivar — initial PostgreSQL schema
-- Requires PostgreSQL 13+ (gen_random_uuid, identity columns).
-- Catalog tables (breeders, strains) are intentionally minimal placeholders.
-- See docs/decisions.md and docs/data-model.md for intent.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type unit_system as enum ('metric', 'imperial');

create type trust_content_type as enum ('text', 'media');

create type content_status as enum ('draft', 'pending', 'approved', 'rejected', 'hidden');

create type opinion_origin as enum ('user', 'legacy', 'import');

create type sentiment as enum ('liked', 'disliked', 'experienced');

create type environment_type as enum ('indoor', 'outdoor', 'greenhouse');

create type grow_difficulty as enum ('easy', 'medium', 'hard');

create type odor_level as enum ('low', 'medium', 'high');

create type media_type as enum ('image', 'video');

create type media_stage as enum ('seedling', 'veg', 'flower', 'harvest', 'cured', 'other');

create type ranking_state as enum ('seeded', 'draft', 'published', 'archived');

create type moderation_status as enum ('not_submitted', 'pending', 'approved', 'rejected');

create type ranking_tier as enum ('S', 'A', 'B', 'C', 'D');

create type elevation_source as enum ('user', 'city_centroid', 'dem');

create type trust_level as enum ('new', 'probation', 'trusted', 'restricted');

create type moderation_outcome as enum ('approve', 'reject', 'hold');

create type decision_source as enum ('ai_auto', 'ai_sampled', 'human', 'report');

create type report_status as enum ('open', 'resolved', 'dismissed');

create type appeal_status as enum ('open', 'upheld', 'overturned');

create type queue_status as enum ('pending', 'claimed', 'completed');

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  handle text not null unique,
  created_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  merged_into_profile_id uuid references profiles(id) on delete set null,
  locale text,
  unit_system unit_system,
  consent_analytics boolean not null default false,
  consent_personalization boolean not null default false,
  consent_version integer,
  consented_at timestamptz,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  updated_at timestamptz not null default now(),
  check (merged_into_profile_id is null or merged_into_profile_id <> id)
);

create unique index profiles_user_uq
  on profiles (user_id)
  where user_id is not null and merged_into_profile_id is null;

create index profiles_merged_idx
  on profiles (merged_into_profile_id)
  where merged_into_profile_id is not null;

create table sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  entry_surface text,
  check (ended_at is null or ended_at >= started_at)
);

create index sessions_profile_idx on sessions (profile_id, started_at desc);

-- ---------------------------------------------------------------------------
-- Catalog placeholders
-- ---------------------------------------------------------------------------

create table breeders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table strains (
  id uuid primary key default gen_random_uuid(),
  breeder_id uuid not null references breeders(id) on delete restrict,
  name text not null,
  slug text not null unique,
  seed_type text,
  genetics_type text,
  sativa_ratio smallint check (sativa_ratio is null or sativa_ratio between 0 and 100),
  created_at timestamptz not null default now()
);

create index strains_breeder_idx on strains (breeder_id);

-- ---------------------------------------------------------------------------
-- Curated lists and translations
-- ---------------------------------------------------------------------------

create table curated_lists (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  source_locale text not null default 'en',
  kind text not null default 'editorial', -- editorial | seasonal | collection | sponsored
  title text not null,
  subtitle text,
  description text,
  is_published boolean not null default false,
  published_at timestamptz,
  sort_mode text not null default 'manual', -- manual | metric
  sort_metric text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index curated_lists_published_idx
  on curated_lists (is_published, published_at desc)
  where is_published;

create table curated_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references curated_lists(id) on delete cascade,
  strain_id uuid not null references strains(id) on delete cascade,
  position integer not null default 0,
  note text,
  created_at timestamptz not null default now(),
  unique (list_id, strain_id),
  check (position >= 0)
);

create index curated_list_items_order_idx on curated_list_items (list_id, position);

-- One row per (entity, field, locale) for editorial/catalog text that is
-- authored once and reused across surfaces. Never holds UGC text.
create table content_translations (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,        -- strain | breeder | curated_list | trait | category
  entity_id uuid not null,
  field text not null,              -- title | subtitle | description | short_note
  locale text not null,
  value text not null,
  source text not null default 'human', -- human | machine
  status text not null default 'approved', -- draft | approved
  translated_from_locale text,
  content_version integer,
  updated_at timestamptz not null default now(),
  unique (entity_type, entity_id, field, locale)
);

create index content_translations_lookup_idx
  on content_translations (entity_type, entity_id, locale);

-- ---------------------------------------------------------------------------
-- Regions
-- ---------------------------------------------------------------------------

create table regions (
  id uuid primary key default gen_random_uuid(),
  geonames_id bigint unique,
  name text not null,
  admin1 text,
  country_code text,
  population integer check (population is null or population >= 0),
  centroid_lat numeric(9, 6) check (centroid_lat is null or centroid_lat between -90 and 90),
  centroid_lon numeric(9, 6) check (centroid_lon is null or centroid_lon between -180 and 180),
  elevation_m integer,
  climate_zone text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Opinions
-- ---------------------------------------------------------------------------

create table strain_opinions (
  id uuid primary key default gen_random_uuid(),
  strain_id uuid not null references strains(id) on delete cascade,
  profile_id uuid references profiles(id) on delete cascade,
  user_id uuid references users(id) on delete set null,
  origin opinion_origin not null default 'user',
  source_ref text,
  status content_status not null default 'draft',
  rating numeric(2, 1),
  rating_raw numeric,
  rating_scale numeric,
  body text,
  locale text,
  sativa_perceived_pct smallint,
  sativa_preferred_pct smallint,
  environment environment_type,
  grow_difficulty grow_difficulty,
  odor_level odor_level,
  cycle_days integer,
  flower_days integer,
  harvest_month smallint,
  harvest_week smallint,
  mature_at_harvest boolean,
  mature_height_cm numeric(8, 2),
  mature_height_in numeric generated always as (mature_height_cm / 2.54) stored,
  yield_g_per_plant numeric(10, 2),
  yield_oz_per_plant numeric generated always as (yield_g_per_plant / 28.3495) stored,
  yield_g_per_m2 numeric(10, 2),
  yield_oz_per_ft2 numeric generated always as (yield_g_per_m2 / 28.3495 * 0.092903) stored,
  region_id uuid references regions(id) on delete set null,
  elevation_m integer,
  elevation_source elevation_source,
  climate_zone text,
  location_consent_at timestamptz,
  version integer not null default 1,
  like_count integer not null default 0,
  reply_count integer not null default 0,
  ai_verdict jsonb,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (origin <> 'user' or profile_id is not null),
  check (rating is null or rating between 1 and 5),
  check (rating_scale is null or rating_scale > 0),
  check (sativa_perceived_pct is null or sativa_perceived_pct between 0 and 100),
  check (sativa_preferred_pct is null or sativa_preferred_pct between 0 and 100),
  check (cycle_days is null or cycle_days > 0),
  check (flower_days is null or flower_days > 0),
  check (harvest_month is null or harvest_month between 1 and 12),
  check (harvest_week is null or harvest_week between 1 and 5),
  check ((harvest_week is null) = (harvest_month is null)),
  check (mature_height_cm is null or mature_height_cm > 0),
  check (yield_g_per_plant is null or yield_g_per_plant >= 0),
  check (yield_g_per_m2 is null or yield_g_per_m2 >= 0),
  check (version > 0),
  check (like_count >= 0 and reply_count >= 0),
  check (region_id is null or (environment is not null and environment in ('outdoor', 'greenhouse')))
);

create unique index strain_opinions_user_strain_uq
  on strain_opinions (profile_id, strain_id)
  where profile_id is not null and deleted_at is null;

create index strain_opinions_strain_status_idx
  on strain_opinions (strain_id, status, approved_at desc);

create index strain_opinions_profile_idx on strain_opinions (profile_id, created_at desc);

create table opinion_traits (
  id uuid primary key default gen_random_uuid(),
  opinion_id uuid not null references strain_opinions(id) on delete cascade,
  trait_key text not null,
  sentiment sentiment not null,
  created_at timestamptz not null default now(),
  unique (opinion_id, trait_key, sentiment)
);

create index opinion_traits_trait_idx on opinion_traits (trait_key, sentiment);

create table opinion_media (
  id uuid primary key default gen_random_uuid(),
  opinion_id uuid not null references strain_opinions(id) on delete cascade,
  type media_type not null,
  url text not null,
  poster_url text,
  caption text,
  stage media_stage,
  duration_seconds numeric(8, 2) check (duration_seconds is null or duration_seconds >= 0),
  status content_status not null default 'pending',
  ai_verdict jsonb,
  like_count integer not null default 0 check (like_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index opinion_media_opinion_idx on opinion_media (opinion_id, created_at desc);
create index opinion_media_pending_idx on opinion_media (status, created_at) where status = 'pending';

-- ---------------------------------------------------------------------------
-- Rankings
-- ---------------------------------------------------------------------------

create table ranking_lists (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references profiles(id) on delete cascade,
  slug text,
  title text not null,
  description text,
  locale text,
  principal boolean not null default false,
  is_public boolean not null default false,
  show_d_tier boolean not null default false,
  state ranking_state not null default 'draft',
  moderation_status moderation_status not null default 'not_submitted',
  content_hash text,
  seeded_at timestamptz,
  approved_at timestamptz,
  ai_verdict jsonb,
  like_count integer not null default 0 check (like_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (not is_public or slug is not null)
);

create unique index ranking_lists_principal_uq
  on ranking_lists (owner_profile_id)
  where principal and deleted_at is null;

create unique index ranking_lists_public_slug_uq
  on ranking_lists (slug)
  where is_public and slug is not null and deleted_at is null;

create index ranking_lists_owner_idx on ranking_lists (owner_profile_id, created_at desc);
create index ranking_lists_public_idx on ranking_lists (is_public, approved_at desc) where is_public;

create table ranking_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references ranking_lists(id) on delete cascade,
  strain_id uuid not null references strains(id) on delete restrict,
  tier ranking_tier not null,
  position numeric(12, 6) not null default 0,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (list_id, strain_id),
  check (position >= 0)
);

create index ranking_items_order_idx on ranking_items (list_id, tier, position);

-- ---------------------------------------------------------------------------
-- Finder
-- ---------------------------------------------------------------------------

create table finder_sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  reference_strain_id uuid references strains(id) on delete set null,
  display_order jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index finder_sessions_profile_idx on finder_sessions (profile_id, created_at desc);

create table finder_criteria (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references finder_sessions(id) on delete cascade,
  trait_key text not null,
  criterion_values jsonb not null default '{}'::jsonb,
  selection_rank integer not null default 0,
  added_at timestamptz not null default now(),
  removed_at timestamptz,
  check (selection_rank >= 0)
);

create unique index finder_criteria_active_uq
  on finder_criteria (session_id, trait_key)
  where removed_at is null;

create index finder_criteria_trait_idx on finder_criteria (trait_key);

create table finder_drafts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  strain_id uuid not null references strains(id) on delete cascade,
  sativa_perceived_pct smallint check (sativa_perceived_pct is null or sativa_perceived_pct between 0 and 100),
  promoted_opinion_id uuid references strain_opinions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, strain_id)
);

create index finder_drafts_profile_idx on finder_drafts (profile_id, updated_at desc);

create table finder_draft_traits (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references finder_drafts(id) on delete cascade,
  trait_key text not null,
  sentiment sentiment not null,
  created_at timestamptz not null default now(),
  unique (draft_id, trait_key, sentiment),
  check (sentiment <> 'experienced')
);

-- ---------------------------------------------------------------------------
-- Replies and likes
-- ---------------------------------------------------------------------------

create table opinion_replies (
  id uuid primary key default gen_random_uuid(),
  opinion_id uuid not null references strain_opinions(id) on delete cascade,
  author_profile_id uuid not null references profiles(id) on delete cascade,
  parent_reply_id uuid references opinion_replies(id) on delete cascade,
  depth smallint not null,
  body text not null,
  locale text,
  status content_status not null default 'pending',
  ai_verdict jsonb,
  like_count integer not null default 0 check (like_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (depth in (1, 2)),
  check ((depth = 1 and parent_reply_id is null) or (depth = 2 and parent_reply_id is not null))
);

create index opinion_replies_opinion_idx on opinion_replies (opinion_id, created_at);
create index opinion_replies_parent_idx on opinion_replies (parent_reply_id) where parent_reply_id is not null;

create table likes (
  id uuid primary key default gen_random_uuid(),
  actor_profile_id uuid not null references profiles(id) on delete cascade,
  opinion_id uuid references strain_opinions(id) on delete cascade,
  ranking_id uuid references ranking_lists(id) on delete cascade,
  media_id uuid references opinion_media(id) on delete cascade,
  reply_id uuid references opinion_replies(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(opinion_id, ranking_id, media_id, reply_id) = 1)
);

create unique index likes_opinion_uq
  on likes (actor_profile_id, opinion_id)
  where opinion_id is not null;

create unique index likes_ranking_uq
  on likes (actor_profile_id, ranking_id)
  where ranking_id is not null;

create unique index likes_media_uq
  on likes (actor_profile_id, media_id)
  where media_id is not null;

create unique index likes_reply_uq
  on likes (actor_profile_id, reply_id)
  where reply_id is not null;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------

create table notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_profile_id uuid not null references profiles(id) on delete cascade,
  actor_profile_id uuid references profiles(id) on delete set null,
  type text not null,
  opinion_id uuid references strain_opinions(id) on delete cascade,
  ranking_id uuid references ranking_lists(id) on delete cascade,
  media_id uuid references opinion_media(id) on delete cascade,
  reply_id uuid references opinion_replies(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  dedupe_key text unique,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (actor_profile_id is null or actor_profile_id <> recipient_profile_id)
);

create index notifications_recipient_idx on notifications (recipient_profile_id, created_at desc);
create index notifications_unread_idx on notifications (recipient_profile_id, created_at desc) where read_at is null;

-- ---------------------------------------------------------------------------
-- Trust and moderation
-- ---------------------------------------------------------------------------

create table profile_trust (
  profile_id uuid not null references profiles(id) on delete cascade,
  content_type trust_content_type not null,
  level trust_level not null default 'new',
  score numeric(6, 3) not null default 0,
  approved_count integer not null default 0,
  rejected_count integer not null default 0,
  active_strikes integer not null default 0,
  probation_until timestamptz,
  last_violation_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (profile_id, content_type),
  check (approved_count >= 0 and rejected_count >= 0 and active_strikes >= 0)
);

create table trust_events (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  content_type trust_content_type not null,
  event_type text not null,
  delta integer not null default 0,
  reason_code text,
  source_type text,
  source_id uuid,
  created_at timestamptz not null default now()
);

create index trust_events_profile_idx on trust_events (profile_id, created_at desc);

create table moderation_policies (
  id uuid primary key default gen_random_uuid(),
  version integer not null,
  content_type trust_content_type not null,
  trust_level trust_level not null,
  ai_required boolean not null default true,
  pre_publish_human boolean not null default false,
  human_sample_rate numeric(4, 3) not null default 0,
  min_account_age_hours integer not null default 0,
  min_approved_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (version, content_type, trust_level),
  check (human_sample_rate between 0 and 1)
);

create table moderation_decisions (
  id uuid primary key default gen_random_uuid(),
  target_type text not null,
  target_id uuid not null,
  content_version integer not null,
  policy_id uuid references moderation_policies(id) on delete restrict,
  trust_level_at_submission trust_level not null,
  ai_verdict jsonb,
  ai_score numeric(6, 3),
  decision moderation_outcome not null,
  decision_source decision_source not null,
  reviewer_user_id uuid references users(id) on delete set null,
  reason_codes text[] not null default '{}',
  decided_at timestamptz not null default now()
);

create index moderation_decisions_target_idx on moderation_decisions (target_type, target_id, content_version);
create index moderation_decisions_decided_idx on moderation_decisions (decided_at desc);

create table moderation_strikes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  content_type trust_content_type not null,
  target_type text not null,
  target_id uuid not null,
  reason_code text not null,
  severity smallint not null default 1,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  overturned_at timestamptz,
  overturned_by uuid references users(id) on delete set null,
  check (severity between 1 and 3)
);

create index moderation_strikes_profile_idx on moderation_strikes (profile_id, created_at desc);

create table moderation_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_profile_id uuid not null references profiles(id) on delete cascade,
  target_type text not null,
  target_id uuid not null,
  reason_code text not null,
  status report_status not null default 'open',
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution text
);

create index moderation_reports_target_idx on moderation_reports (target_type, target_id);
create index moderation_reports_open_idx on moderation_reports (created_at) where status = 'open';

create table moderation_appeals (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references moderation_decisions(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  message text not null,
  status appeal_status not null default 'open',
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references users(id) on delete set null
);

create table moderation_queue (
  id uuid primary key default gen_random_uuid(),
  target_type text not null,
  target_id uuid not null,
  decision_id uuid references moderation_decisions(id) on delete set null,
  priority integer not null default 0,
  reason text,
  status queue_status not null default 'pending',
  assigned_to uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  completed_at timestamptz
);

create index moderation_queue_status_idx on moderation_queue (status, priority desc, created_at);

-- ---------------------------------------------------------------------------
-- Projections
-- ---------------------------------------------------------------------------

create table profile_strain_signals (
  profile_id uuid not null references profiles(id) on delete cascade,
  strain_id uuid not null references strains(id) on delete cascade,
  view_count integer not null default 0,
  engaged_view_count integer not null default 0,
  total_dwell_ms bigint not null default 0,
  wishlisted boolean not null default false,
  rating numeric(2, 1),
  reference_count integer not null default 0,
  score numeric(8, 3) not null default 0,
  opinion_id uuid references strain_opinions(id) on delete set null,
  ranking_tier ranking_tier,
  last_seen_at timestamptz,
  primary key (profile_id, strain_id),
  check (view_count >= 0 and engaged_view_count >= 0 and total_dwell_ms >= 0 and reference_count >= 0)
);

create table profile_trait_affinities (
  profile_id uuid not null references profiles(id) on delete cascade,
  trait_key text not null,
  positive_score numeric(10, 4) not null default 0,
  negative_score numeric(10, 4) not null default 0,
  explicit_count integer not null default 0,
  inferred_score numeric(10, 4) not null default 0,
  confidence numeric(4, 3) not null default 0,
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  primary key (profile_id, trait_key),
  check (explicit_count >= 0),
  check (confidence between 0 and 1)
);

create index profile_trait_affinities_trait_idx on profile_trait_affinities (trait_key);

create table profile_category_priority (
  profile_id uuid not null references profiles(id) on delete cascade,
  category text not null,
  exposure_count integer not null default 0,
  selection_count integer not null default 0,
  priority_score numeric(10, 4) not null default 0,
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  primary key (profile_id, category),
  check (exposure_count >= 0 and selection_count >= 0)
);

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------

create table events (
  id bigint generated always as identity primary key,
  event_id uuid not null unique default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete cascade,
  session_id uuid references sessions(id) on delete set null,
  type text not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  strain_id uuid references strains(id) on delete set null,
  breeder_id uuid references breeders(id) on delete set null,
  curated_list_id uuid references curated_lists(id) on delete set null,
  ranking_list_id uuid references ranking_lists(id) on delete set null,
  trait_key text,
  selection_rank integer,
  payload jsonb not null default '{}'::jsonb,
  check (selection_rank is null or selection_rank >= 0)
);

create index events_profile_idx on events (profile_id, occurred_at desc);
create index events_type_idx on events (type, occurred_at desc);
create index events_strain_idx on events (strain_id, occurred_at desc);
create index events_curated_list_idx on events (curated_list_id, occurred_at desc);
create index events_ranking_list_idx on events (ranking_list_id, occurred_at desc);
create index events_session_idx on events (session_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger curated_lists_set_updated_at
  before update on curated_lists
  for each row execute function set_updated_at();

create trigger profiles_set_updated_at
  before update on profiles
  for each row execute function set_updated_at();

create trigger strain_opinions_set_updated_at
  before update on strain_opinions
  for each row execute function set_updated_at();

create trigger opinion_media_set_updated_at
  before update on opinion_media
  for each row execute function set_updated_at();

create trigger ranking_lists_set_updated_at
  before update on ranking_lists
  for each row execute function set_updated_at();

create trigger ranking_items_set_updated_at
  before update on ranking_items
  for each row execute function set_updated_at();

create trigger finder_drafts_set_updated_at
  before update on finder_drafts
  for each row execute function set_updated_at();

create trigger opinion_replies_set_updated_at
  before update on opinion_replies
  for each row execute function set_updated_at();

create trigger profile_trust_set_updated_at
  before update on profile_trust
  for each row execute function set_updated_at();
