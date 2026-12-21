# StrainYard — Data Model Reference

**Status:** initial schema plus catalog attributes, source-harvest aggregates, derived catalog summaries, and opinion-backed chart reads
**Last updated:** 2026-12-21
**Executable schema:** [`db/migrations/0001_init.sql`](../db/migrations/0001_init.sql), with later migrations applied in order

This document explains intent, invariants, and retention. Column types live in the SQL file.

---

## Conventions

- Primary keys are UUIDs unless stated otherwise.
- Timestamps are `timestamptz`, stored in UTC.
- Canonical trait keys are language-neutral: `flavor:mint`, `effect:mellow`, `side_effect:anxiety`, `use:sleep`.
- Soft deletion uses `deleted_at`. Administrative takedowns use `status = 'hidden'`.
- Metric units are canonical. Imperial columns are generated.
- Catalog tables (`breeders`, `strains`, `strain_traits`, plus `strain_source_stats`) carry the scalar summaries and trait weights the finder scores. The catalog is populated from the GrowDiaries source database by the standalone importer (`../../strainyard-importer`); source harvests become per-strain arrays/counts in `strain_source_stats` (not opinion rows). `refresh_strain_aggregates(strain_id)` derives the catalog columns and `strain_traits` from `strain_source_stats` plus approved `origin = 'user'` opinions with equal weight. Chart distributions read approved user opinions and source-stats arrays at request time and fall back to a synthetic spread only when there are too few samples.

---

## High-level relationships

```mermaid
erDiagram
  users ||--o{ profiles : owns
  profiles ||--o{ sessions : has
  profiles ||--o{ strain_opinions : writes
  strains ||--o{ strain_opinions : receives
  strains ||--o| strain_source_stats : summarizes
  strain_opinions ||--o{ opinion_traits : has
  strain_opinions ||--o{ opinion_media : has
  strain_opinions ||--o{ opinion_replies : has
  opinion_replies ||--o{ opinion_replies : parent
  profiles ||--o{ ranking_lists : owns
  ranking_lists ||--o{ ranking_items : contains
  strains ||--o{ ranking_items : placed
  profiles ||--o{ finder_sessions : runs
  finder_sessions ||--o{ finder_criteria : contains
  profiles ||--o{ finder_drafts : drafts
  strains ||--o{ finder_drafts : about
  profiles ||--o{ likes : gives
  profiles ||--o{ notifications : receives
  profiles ||--o{ profile_trust : has
  curated_lists ||--o{ curated_list_items : contains
  strains ||--o{ curated_list_items : listed
  curated_lists ||--o{ events : recorded_in
```

---

## Identity

### `users`
Account records. Authentication may be delegated to an auth provider; this table is the local FK anchor.

### `profiles`
One row per browser identity or account. `user_id` is null for anonymous profiles. On registration the profile is claimed; on login elsewhere, an anonymous profile is merged into the account profile via `merged_into_profile_id`.

Key fields: `locale`, `unit_system`, consent flags, `last_seen_at`.

Invariant: at most one unmerged profile per user.

### `sessions`
Application sessions used for event grouping. `entry_surface` is optional.

---

## Events and projections

### `events`
Append-only behavioral log. `event_id` is the idempotency key. `payload` holds event-specific properties.

Event families:

- Strain: `strain_viewed`, `reference_selected`.
- Finder: `finder_started`, `finder_criterion_added`, `finder_criterion_updated`, `finder_criterion_removed`, `finder_reset`.
- Opinions: `opinion_submitted`.
- Rankings: `ranking_created`, `ranking_item_confirmed`, `ranking_item_moved`, `ranking_published`.
- Wishlist: `wishlist_item_added`, `wishlist_item_removed`.
- UGC: `like_added`, `like_removed`, `reply_submitted`.
- Discovery: `breeder_viewed`, `list_viewed` (curated), `ranking_viewed`, `recommendation_surface_viewed`, `recommendation_clicked`.
- Identity: `profile_claimed`, `profile_merged`.

`strain_engaged_view` is not an event; it is derived from `strain_viewed` properties.

### `profile_strain_signals`
Per-profile, per-strain projection: view counts, dwell, wishlist state, rating, reference count, score, last seen.

### `profile_trait_affinities`
Per-profile affinity scores by trait: positive and negative scores, explicit count, confidence, first/last seen.

### `profile_category_priority`
Per-profile, per-category priority (flavor, effects, grow, etc.). This is where "grower vs smoker" lives; it is not the sum of leaf affinities.

---

## Opinions

### `strain_opinions`
One editable opinion per user per strain. This table holds user-generated content only; source harvests are never inserted here (they live in `strain_source_stats` as aggregate inputs).

Fields cover rating, review text, perceived and preferred sativa balance, environment, grow difficulty, odor, cycle/flower days, outdoor harvest timing, height, yield, outdoor region/elevation, moderation status, and content version. The schema retains the `origin` enum (`user`, `legacy`, `import`) and `source_ref` for compatibility/future migrations, but the app and importer currently write only `origin = 'user'` rows.

Public community reviews are the approved, non-deleted `origin = 'user'` rows. The profile headline buckets `harvest_count` plus approved user opinions into `5+`, `10+`, `20+`, `50+`, `100+`, or `500+ reviews`; the reviews-section count reflects visible member reviews only.

Invariants:

- `origin = 'user'` requires `profile_id`.
- Unique `(profile_id, strain_id)` where `profile_id` is not null and not deleted.
- Ratings on user opinions are stored on a 1–5 scale; constraints accept 0.5–5. Source 0–10 ratings are normalized to 1–5 before entering `strain_source_stats.rating_values`.
- Approved user opinions carry the same weight as each source harvest value in `strain_source_stats`; the importer never reads or modifies `strain_opinions`.
- `sativa_preferred_pct = sativa_perceived_pct` means "just right"; null means unanswered.
- `region_id` is only set for outdoor or greenhouse grows.
- `harvest_month` is 1–12 and `harvest_week` is 1–5; they are either both set or both null. Compare climates in hemisphere-normalized terms, since a southern outdoor harvest falls in March–April.
- `mature_at_harvest` records whether buds were fully mature when cut.

### `opinion_traits`
Multi-valued traits with `sentiment` (`liked`, `disliked`, `experienced`). Canonical keys only. No per-trait source or confidence in the first release.

Source harvests map positive effects to `effect:<label>` weights and taste labels to `flavor:<label>` weights in `strain_source_stats.trait_counts`; negative `side_effect:*` labels are currently parsed but not persisted. Both taste and effect labels are normalized by the importer to the catalog vocabulary before storage — see the mapping tables in [`strainyard-importer/README.md`](../../strainyard-importer/README.md#source-harvest--strain_source_stats-mapping).

### `opinion_media`
Photos/videos attached to an opinion. Includes grow `stage`, video poster/duration, moderation status, and like count. Uploaded files add `storage_key` and `mime_type` and are served through `/api/media/<id>`; files live outside `public/`.

### `review_media_uploads`
Short-lived staging rows for files uploaded from the review composer before the review is submitted. Rows belong to one profile, are promoted into `opinion_media` with the same id on submission, and expire after 24 hours if abandoned.

### `opinion_replies`
Two levels maximum. `depth` is 1 or 2; a depth-2 reply must have a parent. Replies have their own moderation status and like count.

### `likes`
Exactly one target per row: opinion, ranking, media, or reply. Unique per actor/target. Self-likes are rejected in the application layer.

---

## Finder

### `finder_sessions`
Every finder run. `reference_strain_id` is nullable. `display_order` records the trait pills as displayed, so order can be analyzed against a stable baseline.

### `finder_criteria`
One active row per trait per session. `criterion_values` is JSONB; `selection_rank` is the order the user added criteria; `removed_at` marks removal without destroying history.

### `finder_drafts`
Opinion prefill about one reference strain. Keyed by profile and strain. Contains perceived sativa balance and promoted opinion link. Traits live in `finder_draft_traits` with `liked`/`disliked` sentiment.

Drafts are never used in averages. They are promoted to a pending opinion only on review submission.

---

## Rankings

### `ranking_lists`
Owner, title, description, locale, visibility, `principal`, state, moderation status, and `seeded_at`. The principal list is unique per owner.

State and moderation are separate: `state` (`seeded`, `draft`, `published`, `archived`) and `moderation_status` (`not_submitted`, `pending`, `approved`, `rejected`). Only public rankings enter moderation, and only text changes re-enter it.

### `ranking_items`
Tier (`S`–`D`), fractional `position`, and `confirmed_at`. Seeded items must be confirmed before the list can be saved. There is no per-item source or confidence.

Reasons are not duplicated here; they are read from the strain's opinion traits.

---

## Moderation and trust

### `profile_trust`
Per-profile, per-content-type trust level (`new`, `probation`, `trusted`, `restricted`), score, counts, active strikes, and probation end.

### `trust_events`
Append-only trust history; `profile_trust` is a projection.

### `moderation_policies`
Versioned rules per content type and trust level: AI required, pre-publication human review, sample rate, minimum account age, minimum approved count.

### `moderation_decisions`
One row per content version evaluated. Stores the policy used, trust level at submission, AI verdict, final decision, decision source, reviewer, and reason codes.

### `moderation_strikes`
Human-confirmed violations only. Supports expiry and appeal overturn.

### `moderation_reports`, `moderation_appeals`, `moderation_queue`
Community reports, author appeals, and the operational review queue.

---

## Catalog and editorial content

### `breeders` and `strains`
The scored catalog. `breeders` carries a short uppercase `code` (2–6 characters, unique), which is the inline mnemonic the UI shows — "Gorilla Cookies Auto (FB)". A `before insert` trigger derives a unique code from the breeder name when no code is supplied (e.g. Fast Buds → FB, Royal Queen Seeds → RQS; collisions get a numeric suffix).

`strains` is keyed to a breeder and uniquely addressed by `(breeder_id, slug)`, so the public URL is `/strain/<breeder-slug>/<strain-slug>`; the former global slug and `legacy_id` columns were removed for the source-backed catalog. It carries the scalars ranking uses: `seed_type`, `sativa_ratio`, `rating`, `popularity_views`, `trending_score`, `odor_level`, `ease_easy/medium/hard`, `duration_weeks`, `height_cm`, `yield_indoor_g_m2`, `yield_outdoor_g_plant`, and `tags`.

The derived catalog columns are refreshed by `refresh_strain_aggregates(strain_id)` from `strain_source_stats` plus approved, non-deleted `origin = 'user'` opinions with equal per-value weight; migration `0010_indoor_height.sql` restricts `height_cm` to rows/values not marked `outdoor`, and the source stats arrays already exclude outdoor heights. It is called by the importer for affected strains and by review approval. `seed_type` comes from the source; `short_note`, `tags`, `popularity_views`, and `trending_score` remain from the original mockup schema and are not populated by the importer yet (defaults/empty).

### `strain_source_stats`
One row per target strain populated by the standalone importer from all source harvests of a qualifying strain. It is compact source-side aggregate input, not an opinion table:

- `source_strain_id` (unique), `criteria_version`, `harvest_count`, `synced_at`.
- Value arrays, one entry per harvest observation: `rating_values` (1–5), `sativa_values`, `ease_values`, `odor_values`, `duration_values` (weeks on the strain's seed-type clock), `height_values` (non-outdoor), `yield_indoor_m2_values`, `yield_indoor_plant_values`, `yield_plant_values`.
- `trait_counts` JSONB mapping canonical `flavor:*`/`effect:*` keys to harvest mention weights. Taste and effect labels are normalized to the catalog vocabulary by the importer before they land here: source-only labels are renamed or converted into canonical targets, so values may be fractional (`Cream`, `Caramel`, `Tropical`, and context-mapped `Happy`/`Uplifted`/`Relaxed`/`Giggly`). The effect vocabulary is the eight chart effects (`energetic`, `creative`, `social`, `euphoric`, `tingly`, `mellow`, `couch-lock`, `sleepy`) plus the two mention-only effects (`hungry`, `giggly`). `flavor:cream`, `flavor:caramel`, `flavor:tropical`, and the removed effect labels (`happy`, `uplifted`, `talkative`, `relaxed`) never appear in this column or in `strain_traits`.

The importer upserts a row only when its mapped values change; rows for strains that no longer qualify are deleted and their aggregate recomputed from user opinions only. The value arrays also supply source-side samples to `lib/strain-distributions.ts` for ridge charts without storing harvest rows as opinions.

Field-level caveats that matter for correctness:

- **`duration_weeks` has two meanings.** It is seed-to-harvest for autoflowers and flowering time only for photoperiods. Code that compares speed across seed types must convert through `weeksToHarvest` (see `docs/decisions.md` §5.4).
- **Ease is a split, not a score.** `ease_easy`, `ease_medium`, and `ease_hard` are grower shares that sum to 100; ranking weighs the easy share against the hard share rather than picking one number.
- **Indoor height.** `height_cm` is the median over source non-outdoor heights and approved user opinions not marked `outdoor`; the Plant Height Indoors chart uses that scope for both its summary and ridge samples.
- **Indoor yield chart.** `yield_outdoor_g_plant` remains the all-approved per-plant yield summary (source `yield_plant_values` + user opinions) used for ranking and notes, while the Yield per Plant Indoors chart and candidate summaries derive their value and samples from indoor values only (source `yield_indoor_plant_values` + approved indoor user opinions).
- **Balance consensus.** `sativa_ratio` is stored as the average of source + approved user `sativa_perceived_pct` values, while the app derives the displayed balance and finder summary from a Huber-weighted consensus over those samples (`lib/finder/balance.ts`), which limits the pull of outlier votes.
- **Chart samples.** Ridge charts read individual measurements from approved user opinions (`sativa_perceived_pct`, `cycle_days`/`flower_days`, `mature_height_cm`, `yield_g_per_plant`) and from `strain_source_stats` arrays through `lib/strain-distributions.ts`, falling back to a synthetic spread when there are too few samples.

### `strain_traits`
Flavor and effect weights using the same canonical keys as user opinions (`flavor:berries`, `effect:mellow`), so catalog data and opinion data are queried identically. One key convention for both is the point. `refresh_strain_aggregates` rebuilds a strain's rows by summing `strain_source_stats.trait_counts` and distinct approved user-opinion trait mentions (sentiment `liked` or `experienced`) for `flavor:*` and `effect:*` keys. Because the importer normalizes taste and effect labels on the way in, the table holds only the 18 catalog flavors and 10 catalog effects, and the finder's flavor/effect options match them exactly.

### `curated_lists` / `curated_list_items`
The mockup's carousels ("Most Viewed," "Trending," "Purple Strains") are editorial lists. A list row stores its editorial identity (`slug`, `kind`, `sort_mode`) and its source-language text; other locales live in `content_translations`, not as parallel columns. A list is one entity with a stable slug shared across locales, so links work in every language.

Lists can be `manual` (items ordered by `position`) or `metric` (derived from `sort_metric`, no item rows). `is_published` gates public visibility independently of translation completeness.

### `content_translations`
One row per `(entity_type, entity_id, field, locale)`. Holds **authored catalog text only**: strain descriptions, breeder blurbs, curated-list titles and descriptions, and trait/category labels. `source` distinguishes `human` from `machine`; `status` gates draft translations.

UGC is deliberately excluded. Reviews, replies, ranking titles, and descriptions keep their original `locale` and are translated on demand at render time, never stored here.

Invariants:

- The source-of-truth language lives on the entity row; translations never overwrite it.
- A missing translation falls back to the entity's default language, then to the site default.
- `content_version` links a translation to the revision it translated, so stale rows can be detected.

---

## Outdoor climate

### `regions`
GeoNames-derived region data: name, admin area, country, population, city centroid, elevation, and climate zone. City centroid coordinates are public data, not user locations.

### Opinion location fields
`region_id`, `elevation_m`, `elevation_source`, `climate_zone`, and `location_consent_at`. Exact user coordinates are never stored.

---

## Retention

| Class | Tables | Retention |
|---|---|---|
| Fact | opinions, traits, media, rankings, replies, likes, wishlist, curated lists | Until account/content deletion |
| Behavioral | finder sessions/criteria/drafts, ranking moves, recommendation clicks | 24 months, rolled into monthly snapshots |
| Telemetry | strain views, dwell, scroll, exposures | 90 days |
| System | profile merges, moderation decisions, trust events | 12 months |
| Notifications | notifications | 180 days, or until target deletion |

Raw partitions are dropped only after their snapshot commits.

---

## Core invariants

1. A guest never owns an opinion row. Drafts are promoted on review submission.
2. An opinion belongs to exactly one profile and one strain; user opinions are unique per pair. Source harvests are not opinions and live in `strain_source_stats`.
3. A like targets exactly one object.
4. Replies never exceed depth 2.
5. A principal ranking is unique per owner.
6. Seeded ranking items must be confirmed before save.
7. Public rankings are moderated; private rankings are not.
8. Exact user coordinates are never persisted.
9. Strikes require human confirmation.
10. Projections are durable; raw events are not.
11. Ease shares (`ease_easy` + `ease_medium` + `ease_hard`) sum to 100 when present.
12. A breeder `code` is unique and 2–6 uppercase characters.
13. `strain_opinions` holds user-generated content only; source harvests live in `strain_source_stats` (one row per target strain, unique `source_strain_id`).
14. Source harvest values and approved user opinions carry equal per-value weight in catalog aggregates; anything that changes either source stats or the approved user-opinion set refreshes the strain's aggregates.
15. Public community reviews return only approved, non-deleted `origin = 'user'` opinions; source harvests feed aggregates/charts but are never rendered as reviews.
16. `strains.height_cm` is derived from non-outdoor source heights and non-outdoor approved user opinions, while the Yield per Plant Indoors chart reads indoor-only source and user values.
