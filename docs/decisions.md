# StrainYard — Design Decisions

**Status:** living document  
**Last updated:** 2026-12-18  
**Scope:** user data, opinions, rankings, moderation, outdoor climate tracking, the catalog source/import, and the finder's ranking rules.  
This is a decision record, not an implementation manual. The schema is the executable source of truth; this file explains intent.

For a plain-English version, see [`ux-overview.md`](ux-overview.md). For table-level detail, see [`data-model.md`](data-model.md).

---

## How to use this document

- **Decided** — locked; changing it requires a deliberate migration and an update here.
- **Open** — still being debated; do not build irreversible code around it.
- **Deferred** — intentionally out of scope for the first release.

---

## 1. Stack

**Decided**

- TypeScript end-to-end.
- Next.js (App Router) for rendering, routing, and server endpoints.
- PostgreSQL as the primary database.
- Hand-written SQL migrations applied by a small checksummed runner (`db/migrate.ts`). A typed query layer sits on top; the SQL files remain the single source of truth.
- Tailwind for UI, carrying over the mockup's design language.
- No Python service initially. Personalization starts with SQL and `pgvector` if needed; a Python service is added only if custom model training becomes necessary.

**Why:** the mockup is React + TypeScript, the site is content/SEO-heavy, and all five product requirements (Postgres, UGC, third-party APIs, personalization, i18n) fit a TypeScript server stack.

---

## 2. Identity and anonymous users

**Decided**

- A first-party, `httpOnly` `profile_id` cookie is set on first visit and renewed on each visit.
- "Remembered anonymous user" means **the same browser**. Cross-device continuity requires an account.
- Registration is an identity upgrade, not the start of data collection: the existing profile gets a `user_id`.
- Logging in on a device with an anonymous profile merges it into the account profile using `merged_into_profile_id`.
- No fingerprinting, IP matching, or third-party analytics pixels.
- If personalization consent is required and denied, fall back to a session-only profile.
- Unit system and locale are stored on the profile. Locale is the default; an explicit unit choice overrides it.

**Why:** client-only storage cannot power server-rendered recommendations and is fragile under browser storage eviction. A profile cookie is durable and privacy-scoped.

### 2.1 Social sign-in (Google and Apple)

**Decided**

- Google and Apple are the supported social providers. Both use OAuth 2.0
  Authorization Code with PKCE, state, and nonce. Apple uses `form_post` and a
  short-lived ES256 client-secret JWT.
- Only minimal scopes are requested: verified email and basic profile (name is
  used solely to propose a public handle). No contacts, posts, or friend lists.
- Provider identities attach to the existing `users` row via `oauth_accounts`.
  OAuth-created accounts can link across providers by verified email, but a
  password account is not auto-linked until a signed-in linking flow exists:
  registration has no email verification, so auto-linking by email could be
  pre-hijacked.
- Social sign-up has no handle field; a handle is derived from the provider
  name or email local part, with a numeric suffix on collision. Email and real
  name stay private and are never shown publicly.
- An OAuth login follows the same guest-profile rules as password login:
  a new account claims the anonymous profile, an existing account merges it.
- Age gating remains a separate layer and is still required before launch.

**Why:** matches where cannabis-adjacent products see real adoption while
keeping the public identity pseudonymous and the data collected minimal.

---

## 3. Event model and retention

**Decided**

- Append-only `events` are the behavioral source of truth.
- Durable projections are updated from events and survive raw-event deletion.
- One `strain_viewed` event carries dwell, scroll, and click data; "engaged view" is derived server-side.
- Tiers:
  - **Fact** — wishlist, opinions, rankings, replies: until deletion.
  - **Behavioral** — finder sessions, drafts, ranking moves, recommendation clicks: 24 months, rolled into monthly snapshots before deletion.
  - **Telemetry** — views, dwell, scroll, exposures: 90 days.
  - **System** — identity/merge/moderation events: 12 months.
- Monthly snapshot jobs fold decayed scores into durable projections. A partition is dropped only after its snapshot commits.
- Events and their projection updates are written in the same Postgres transaction at current scale.

**Why:** counters alone lose recency, order, and context, and cannot be replayed when scoring changes. Tiered retention keeps useful history without retaining raw telemetry forever.

---

## 4. Opinions: the single source of truth

**Decided**

- One editable opinion per user per strain. Edits create a new content version and re-enter moderation.
- `origin` is `user`, `legacy`, or `import`. Detailed source is retained in `source_ref` for audit, licensing, and takedowns.
- Source-imported GrowDiaries harvests use `origin = 'legacy'`, `status = 'approved'`, `source_ref = diary_url`, and `source_author = grower`; they have no profile. Approved legacy and user opinions carry equal weight in catalog aggregates. Imported rows are updated/tombstoned in place by the importer, while `origin = 'user'` rows are never read or modified by the importer. Public community reviews return only approved `origin = 'user'` rows; legacy rows remain aggregate and chart inputs and are not rendered as reviews.
- The profile headline review count buckets all approved opinions (legacy and user) into `5+`, `10+`, `20+`, `50+`, `100+`, or `500+ reviews`; the reviews section count reflects only visible member reviews.
- Legacy and imported rows are normalized on insert (ratings, units, dates) and become normal dataset rows.
- Ratings are canonical on a 1–5 scale. A source 0–10 rating is stored as `rating = rating_raw / 2` (one decimal) with `rating_raw` preserved and `rating_scale = 10`, so the UI continues to render 1–5 stars and averages such as 4.6/5.
- Catalog aggregates on `strains` and `strain_traits` are derived from approved opinions by one function, `refresh_strain_aggregates(strain_id)`. It runs when the importer finishes a delta for affected strains and when a review is approved; any later edit/takedown/restore path that changes the approved-opinion set must call it too. The `height_cm` aggregate excludes opinions marked `outdoor` (migration `0010`); other charts derive their distributions at read time from approved opinions (see §5.6).
- `status` lifecycle: `draft → pending → approved | rejected`, with `hidden` as an administrative takedown. Author deletion uses `deleted_at`.
- Reviews are public. There is no user-controlled private/public toggle.
- Multi-valued traits (flavors, effects, side effects, reported uses) live in `opinion_traits`, keyed by canonical language-neutral IDs such as `flavor:mint`, `effect:relaxed`, `side_effect:anxiety`, `use:sleep`.
- `opinion_traits` does not carry per-trait source or confidence for now. The opinion-level `origin` is sufficient because finder drafts are separate and only promoted after confirmation, legacy data is normalized on insert, and traits are not AI-extracted from body text.
- Canonical metric units are stored; imperial values are generated columns. Input in imperial is converted on write.
- Sativa balance stores two numbers: `sativa_perceived_pct` and `sativa_preferred_pct`. Preferred equal to perceived means "just right"; null means unanswered.
- Media is a child of the opinion, has its own moderation status, and stores a grow `stage`.

**Why:** a single opinion row plus normalized traits gives one place to ask "what does this user think about this strain?" without duplicating columns or losing the ability to aggregate.

---

## 5. Finder

**Decided**

- `finder_sessions` represent every finder run, with a nullable `reference_strain_id`.
- `finder_drafts` hold **opinion prefill** about a specific reference strain. They are not sessions.
- A reference-based run creates both: a session for the search criteria and a draft for the opinion answers.
- Guest drafts are keyed to `profile_id`. They are promoted to a `pending` opinion only when the user submits a review. No opinion rows are created for guests.
- Unclaimed guest drafts expire after 90 days.
- Prefill happens only when a reference strain is specified and the user has an approved opinion for it.
- Cross-session trait priority uses frequency + recency, with `first_seen_at` as a tiebreaker. A single old timestamp is not treated as priority.
- "Avoid" constraints apply to both finder matches and recommendations. If an explicit finder criterion conflicts with an avoided trait, the explicit criterion wins and the user sees a warning.

**Why:** search preferences and opinions are different data. Keeping them apart prevents preference guesses from contaminating strain averages.

### 5.1 Where ranking happens

**Decided**

- Ranking runs on the server. The client asks `/api/finder/matches` whenever criteria or the reference change and receives one page of ranked rows; the catalog is never shipped to the browser.
- The URL remains the shareable record of a run (`?flavor=citrus&ref=<uuid>`). The client keeps it in sync with `replaceState`, but local state is the source of truth for rendering.
- Scoring loads the whole catalog into memory. That is correct at the current catalog size (dozens of strains) and is the seam to move into SQL before the catalog reaches the thousands.

**Why:** the mockup ranks on the client because it carries the catalog. At this size either works, but server ranking keeps the client light and lets opinion data enter scoring later without shipping it.

### 5.2 Question shape

**Decided**

- One question at a time. A trait pill either commits immediately (single-value statements such as "Easy to grow" or "Autoflower") or opens a short follow-up panel.
- With a reference strain, questions are phrased as opinions about that strain ("What did the effects balance of {name} feel like to you?") rather than as filters for strangers.
- A follow-up is skipped when its answer is already known. Choosing Autoflower or Photoperiod before "Fast growing", "High yield" or "Compact height" means the seed-type question is settled and the trait commits directly.
- Flagging a trait also flags whatever it implies. All three seed-type-sensitive traits ("Fast growing", "High yield", "Compact height") commit the seed-type criterion alongside the trait, so the exclusion is visible in the summary rather than hidden inside the trait's question.

### 5.3 Seed type: exclusive filters, not scores

**Decided**

- Autoflower and Photoperiod are **mutually exclusive hard filters**. Selecting one clears the other.
- Both committed at once is read as "either type" — the union, which is no restriction — rather than as an empty intersection. This is enforced when parsing the URL as well as in the UI.
- A seed-type criterion filters candidates before scoring. It is not a soft preference averaged with other criteria, which would let a strong flavor score smuggle in an excluded type.

**Why:** a strain is one or the other. Treating that as a score invites results that contradict the visible answer.

### 5.4 Growth speed and the two clocks

**Decided**

- The catalog stores `duration_weeks` with different meanings per seed type: **seed-to-harvest** for autoflowers, **flowering time only** for photoperiods.
- Every cross-type speed comparison goes through `weeksToHarvest`, which adds a **4-week minimum veg period** to a photoperiod's flowering time. Four weeks is a floor, not a measurement, chosen to understate the photoperiod rather than inflate it.
- Charts keep each strain's own metric and label it ("Seed-to-harvest" / "Flowering"). Two charts share an axis only when both sides use the same metric.
- The reference's seed type leans the ranking toward its own type when both types are eligible (a fixed score bonus). With no reference, a smaller lean favors autoflowers.
- When the run forces the **opposite** type from the reference, the speed criterion is excluded from the ranking average rather than compared across clocks. Candidates are ranked by the remaining criteria and by similarity.
- Similarity scoring treats duration as neutral across differing seed types, for the same reason.

**Why:** sorting raw weeks would claim that an 8-week photoperiod flowers faster than a 9-week autoflower, which is false — the photoperiod still needs weeks of vegetive growth. The lean exists because "fast like the strain I already grow" is a type preference as much as a week count; it is capped so a genuinely faster plant can still win.

### 5.5 Yield and height across seed types

**Decided**

- Ranking's single yield metric is **g/plant** (`yield_outdoor_g_plant`), aggregated from all approved non-null harvest yields for indoor and outdoor grows alike. There is no indoor/outdoor follow-up and no g/m² ranking metric; the old `indoor`/`outdoor`/`either` URL values alias to "any".
- The profile and finder charts are **Yield per Plant Indoors** and **Plant Height Indoors**. Yield per Plant Indoors restricts its samples and displayed/compared summary to approved opinions with `environment = 'indoor'`. Plant Height Indoors and the catalog `height_cm` aggregate exclude opinions marked `environment = 'outdoor'` (migration `0010`).
- Both yield and height differ systematically by seed type (initial mockup medians: 135 g/plant autoflower vs 950 photoperiod; 92 cm autoflower vs 110 cm photoperiod). They rank across types through a **parity factor** rather than a hard filter: each type's value is multiplied by `(benchmarkTypical / typeTypical)^SEED_TYPE_PARITY` with `SEED_TYPE_PARITY = 0.6`. Yield levels onto the photoperiod scale; height levels onto the autoflower (compact) scale.
- The parity is deliberately partial: an outstanding autoflower can outrank a weak photoperiod, but the biggest photoperiods still lead yield. `0.6` and the type medians were calibrated against the original 46-strain mockup catalog and are expected to be retuned as the source-grown catalog changes.
- Charts show the stored/derived indoor g/plant and cm values and label the indoor scope; only ranking and row highlights use the levelled values or type-relative ratios.
- Old height URL values (`micro`/`tent`/`open`) alias to "any", like the old yield values.

**Why:** raw numbers would make "High yield" a photoperiod list and "Compact height" an autoflower list every time. A hard type filter would hide real cross-type differences; a partial multiplicative parity corrects most of the gap while keeping the catalog's actual differences visible. Indoor-only chart scopes keep outdoor harvest heights and yields from distorting the charts; highlight labels use type-relative ratios (e.g. ≥1.25× the type's typical yield, ≤0.85× typical height) so a photoperiod is not called compact by autoflower standards or an autoflower modest by photoperiod standards.

### 5.6 Charts, balance consensus, and profile comparisons

**Decided**

- Ridge charts draw their distributions from individual approved `strain_opinions` measurements at read time, falling back to a mockup-style synthetic spread only when there are too few samples. This applies to balance (perceived sativa percentage), duration (cycle/flower days on the strain's own clock), yield, and height. Hover copy says "Rarely reported" when the density is sparse.
- Sativa/indica balance uses the mockup's Huber-weighted consensus over approved perceived-balance votes rather than a raw average. That consensus drives the balance ridge pin and summary, the plain-language labels (`Indica-dominant`, `Sativa-dominant`, `Balanced hybrid`) in the profile header, Similar Strains, and Ranked Matches, and the finder's candidate balance/similarity inputs. Rating stars are replaced by the balance label in the Similar Strains and Ranked Matches rows.
- Flavor pies fold notes below 3% into `Other` when two or more minor notes exist; a single minor note stays named. `Other` is not shown in the legend column; its breakdown is listed below the pie and hovering or focusing that line highlights the `Other` slice. In the chart-by-chart comparison view, the shared flavor labels pin to the top of the viewport while scrolling. The profile pie is sized and centered to align with the effects radar.
- The profile's "Strains Similar to …" section is capped at five similar strains; together with the profile strain as the "This strain" reference, the comparison view has six tiles in an even grid. It uses the same list/chart-by-chart switcher as Ranked Matches, while list rows keep the semantic comparison notes and profile links.
- On the cultivation profile, Odor Level and Grow Difficulty share a column matching the height of the Plant Height Indoors chart; extra vertical space is placed between them so the Grow Difficulty legend aligns with the height chart's Typical line.

**Why:** the catalog keeps scalar summaries for ranking, but individual grower reports carry the texture that makes ridges honest and useful; Huber weighting keeps outlier balance votes from skewing a consensus, and the shared chart/view vocabulary keeps profile and finder comparisons consistent.

### 5.7 Avoid-constraint warnings

**Decided (unbuilt)**

- If an explicit finder criterion conflicts with an avoided trait, the explicit criterion wins and the user sees a warning. The warning needs populated opinions, so it is not built yet.

---

## 6. Wishlist and personal rankings

**Decided**

- **Wishlist** means "want to try." It is intent, not evaluation, and is never used to seed rankings.
- **Personal ranking** is a tiered evaluation: S, A, B, C, D, with localized labels. D means "Not for me."
- Users can drag strains between tiers and reorder within a tier.
- The principal ranking is seeded once from referenced strains and reviewed strains. Seeding stops permanently once the list is initialized (`seeded_at` is set); later additions are manual.
- Seeded reference strains are ordered by first-selected time and distributed across S–C by rank quantile; never D. Reviewed strains seed by rating; hated strains seed into D.
- Seeded items require confirmation. `Save` is disabled until every item is confirmed. `confirmed_at` is stored per item; no per-item `source` or `confidence`.
- Special rankings (e.g., "Best for sleep") are manual and never seeded.
- Public rankings are opt-in. Only `title` and `description` changes trigger re-moderation; tier and position changes do not.
- Public rankings hide the D tier by default and may show it by user choice.
- Ranking reasons are public. Negative reasons are not hidden; moderation handles abuse, not discomfort.
- Likes apply only to public rankings.

**Why:** wishlist removal is ambiguous ("bought it," "consumed it"), so it is not negative evidence. Rankings are explicit, comparative evaluations and are a much stronger preference signal.

---

## 7. UGC interactions

**Decided**

- Likes apply to opinions, rankings, media, and replies. Self-likes are blocked. Counts are denormalized.
- Replies are two levels deep: opinion → reply (depth 1) → reply-to-reply (depth 2). Likes are not replyable.
- Replies use the same moderation pipeline as opinions and media.
- Depth-2 replies notify only the parent reply's author.
- Notifications are in-app first. `dedupe_key` prevents duplicate like notifications; unliking removes the notification.
- Email/push delivery is deferred to a separate delivery table.

---

## 8. Moderation and trust

**Decided**

- AI moderation runs on all UGC, always.
- Trust is tracked **per content type** (`text`, `media`).
- New users: all content is held for pre-publication review.
- Trusted users: content publishes after passing AI checks, with human sampling (rate set by policy) and report-triggered review.
- Trust is not tenure-only. Signals include account age, approved/rejected history, report rate, appeal outcomes, and content risk.
- Strikes are created only after human confirmation, never from an AI rejection alone.
- A confirmed strike moves the user to `probation` until a policy-defined recovery point.
- Appeals can overturn decisions and remove strikes.
- Moderation rules are versioned in `moderation_policies`; decisions record the policy version used.
- Likes require no moderation; they are rate-limited.

**Why:** graduation reduces review load without letting established accounts become unmoderated. AI is a filter, not a judge for edge cases.

---

## 9. Outdoor climate and geolocation

**Decided**

- Location collection is **opt-in**. Indoor grows are never geolocated.
- Media metadata is extracted server-side, then all EXIF/XMP/IPTC metadata is stripped before storage.
- Exact coordinates are **never stored**. Coordinates are used transiently to derive a coarse region.
- Nearest city is chosen from GeoNames `cities15000` filtered to population ≥ 50,000. If none is within a reasonable radius, fall back to the admin-1 region.
- Elevation is seeded from the city centroid, shown to the user, and can be corrected. Store `elevation_m` rounded (e.g., nearest 50 m) and `elevation_source`.
- Outdoor opinions record harvest timing as `harvest_month` + `harvest_week` (both set or both null) and whether buds were fully mature (`mature_at_harvest`).
- Harvest timing is compared in hemisphere-normalized terms: a southern-hemisphere outdoor harvest falls in March–April, so an absolute month cannot be compared raw across regions.
- Climate zone is stored as a snapshot on the opinion; the `regions` table keeps the canonical region climate.

### Catalog translation
**Decided**

- Authored catalog text (strain descriptions, breeder blurbs, curated-list titles/descriptions, trait and category labels) is stored per locale in `content_translations`.
- The entity row keeps the source-of-truth language; translations never overwrite it.
- Translation fallback order: requested locale → entity's authored locale → site default.
- `source` records `human` or `machine`; machine translations are labeled in the UI.
- Strain names and breeder names are treated as proper nouns and are not translated; their slugs remain stable across locales.
- UGC is **not** stored as translations. Reviews, replies, ranking titles, and descriptions keep their original `locale` and are translated on demand at render time with a visible label. If persistence is ever needed, add a versioned translation table rather than overwriting the original.

**Why:** editorial text is written once and reused on many surfaces, so it benefits from durable human translation. UGC is high-volume, edited, and moderation-sensitive; stored translations would drift, multiply moderation surface, and go stale.
- Media `stage` is a hint: seedling/veg/flower suggests on-site; harvest/cured suggests off-site. It is never treated as proof.
- GPS use still requires confirmation because a photo's location may not be the grow site.
- Outdoor performance analytics must not publish averages below a sensible sample threshold.

---

## 10. Privacy and retention

**Decided**

- Raw telemetry: 90 days. Behavioral: 24 months, then snapshots. Facts: until deletion. System: 12 months.
- Account deletion cascades to opinions, rankings, replies, likes, drafts, signals, and notifications, subject to legal retention requirements.
- Consent is explicit and versioned.
- No third-party analytics pixels.
- Age gating and jurisdiction-specific legal review are required before launch.
- Cannabis preference and grow-location data are treated as potentially sensitive.

---

## 11. Catalog source and import

**Decided**

- The GrowDiaries source database is the sole source for `breeders`, `strains`, and legacy harvest rows. The mockup catalog seed script was removed; local `db:reset` leaves the catalog empty until the importer runs.
- A strain is identified by its breeder and strain slugs: `(breeder_id, slug)` is unique and the public route is `/strain/<breeder-slug>/<strain-slug>`. The former mockup-only `legacy_id`, global strain slug uniqueness, and `genetics_type` columns were dropped. Breeder codes are generated by a target trigger from the breeder name when not supplied.
- The importer lives in its own repository (`../strainyard-importer`) so source credentials and the scheduled batch process stay outside the Next.js app. Target schema/migrations remain owned by StrainYard; the importer depends on them.
- Source selection reads `strain_analysis_readiness` in a single `REPEATABLE READ READ ONLY` transaction. Strains qualify at `analysis_ready` (at least five qualifying harvests under the source's active `qualify.*` settings; the active `criteria_version` is logged). Once a strain qualifies, **all** of its harvests are imported, not only qualifying ones.
- The sync writes the delta in one target transaction with an advisory lock, upserts breeders/strains by natural key, maps source harvests to `origin = 'legacy'` opinions keyed by `(strain_id, source_ref)`, tombstones legacy opinions absent from the snapshot, and refreshes aggregates for affected strains. It never touches `origin = 'user'` opinions.
- Local runs reach the VPS source DB through the scraper repo's SSH tunnel (port 5433) and run as a CLI (`npm run sync`, `--dry-run`) or via OS scheduling (`scripts/sync.sh`, launchd at local midnight). Production points `SOURCE_DATABASE_URL` at the source database directly and should use a dedicated SELECT-only role.

**Why:** one database remains the catalog source of truth, source access is isolated from the web app, and equal-weight legacy/user opinions feed the same aggregates without the importer risking UGC.

---

## Open decisions

None of these block the initial schema. Every remaining item is a policy value, a localized string, a derived metric, or a future table.

- Strike expiry period (current proposal: 6–12 months).
- Human sampling rates per trust level and content type.
- Reviewer staffing and queue SLAs.
- Default visibility of the D tier on public rankings.
- Whether notifications aggregate multiple likes into one entry.
- Recommendation algorithm details beyond the affinity projections.
- Exact localized labels for tiers.
- Whether app sessions get their own table beyond `sessions`.
- Whether curated catalog lists get a dedicated table for `events.list_id`.
- Email/push notification delivery.
- Appeal UX and response-time commitments.

---

## Deferred

- ML personalization beyond SQL/`pgvector`.
- Third-party seed-store price integrations.
- Translation of user-generated content. Decided direction: show the original, offer on-demand machine translation with a visible "machine translated" label, and cache with a TTL. Do not store translations as content. If persistence is later required, add a `content_translations` table keyed by source content version — never overwrite the original.
- Full-text search.
- Email/push notifications.
- Payments and commerce.
- Native mobile app.
