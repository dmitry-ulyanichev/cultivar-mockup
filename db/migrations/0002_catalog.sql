-- Catalog attributes needed by the finder.
--
-- The initial schema kept `strains` deliberately minimal. The finder needs
-- ranking signals (rating, popularity, odor) and growing characteristics
-- (ease, duration, height, yield), so those land here.
--
-- Scalars store the *median* of the mockup's distributions. That is what the
-- finder scores against today; full distributions become their own tables when
-- the strain page needs them.
--
-- Flavor and effect weights go in `strain_traits` using the same
-- language-neutral keys as user opinions (`flavor:berries`, `effect:relaxed`).
-- One key convention for catalog data and user data, queried identically.
--
-- `legacy_id` preserves the mockup's original identifier so the seed script is
-- idempotent and old links can be mapped later.

alter table strains
  add column legacy_id text unique,
  add column rating numeric(2, 1),
  add column popularity_views integer not null default 0,
  add column trending_score numeric(8, 3) not null default 0,
  add column odor_level odor_level,
  add column short_note text,
  add column tags text[] not null default '{}',
  add column ease_easy numeric(5, 2),
  add column ease_medium numeric(5, 2),
  add column ease_hard numeric(5, 2),
  add column duration_weeks numeric(4, 1),
  add column height_cm numeric(7, 1),
  add column yield_indoor_g_m2 numeric(8, 1),
  add column yield_outdoor_g_plant numeric(8, 1),
  add column updated_at timestamptz not null default now();

alter table strains
  add constraint strains_rating_range
    check (rating is null or (rating >= 1 and rating <= 5)),
  add constraint strains_popularity_nonneg
    check (popularity_views >= 0),
  add constraint strains_positive_measures
    check (
      (duration_weeks is null or duration_weeks > 0) and
      (height_cm is null or height_cm > 0) and
      (yield_indoor_g_m2 is null or yield_indoor_g_m2 >= 0) and
      (yield_outdoor_g_plant is null or yield_outdoor_g_plant >= 0)
    ),
  add constraint strains_ease_range
    check (
      (ease_easy is null or (ease_easy >= 0 and ease_easy <= 100)) and
      (ease_medium is null or (ease_medium >= 0 and ease_medium <= 100)) and
      (ease_hard is null or (ease_hard >= 0 and ease_hard <= 100))
    );

create index strains_popularity_idx on strains (popularity_views desc);
create index strains_rating_idx on strains (rating desc nulls last);

create table strain_traits (
  strain_id uuid not null references strains(id) on delete cascade,
  trait_key text not null,
  -- Mention count or percentage; the family prefix says which.
  weight numeric(10, 4) not null,
  primary key (strain_id, trait_key),
  check (weight >= 0),
  check (trait_key like '%:%')
);

create index strain_traits_key_idx on strain_traits (trait_key, weight desc);
