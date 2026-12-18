# StrainYard

Data-first cannabis seed discovery and strain comparison for home growers.

This repository started as a design mockup and is now the real application. The
mockup is preserved in `mockup/` as a reference for look and interaction where
the notes below do not say otherwise.

## Layout

| Path | Purpose |
|---|---|
| `app/` | Next.js App Router application |
| `components/` | Shared client components |
| `lib/` | Server utilities (database, identity, events, finder) |
| `db/migrations/` | Ordered SQL migrations — the schema source of truth |
| `db/smoke_test.sql` | Constraint and trigger smoke test |
| `docs/` | Design decisions, data model, and a plain-English overview |
| `mockup/` | Original Vite + React mockup, kept for reference |

The catalog is populated from the GrowDiaries source database by the standalone
importer at `../strainyard-importer` (own repo, CLI and nightly schedule). The
importer handles source access and only the target schema in this repo owns the
tables and aggregate logic it writes to.

## What is built so far

- **Anonymous identity.** `proxy.ts` mints an httpOnly `strainyard_profile`
  cookie on first visit. The profile row is created lazily; registration will
  later claim or merge it.
- **Event ingest.** `POST /api/events` validates the payload, resolves the
  profile from the cookie, creates a server-side session, and writes the event
  and its `profile_strain_signals` projection in one transaction. Duplicate
  `viewId`s are ignored atomically.
- **Strain finder.** `/finder` asks for a reference strain, then for traits one
  pill at a time. Pills commit immediately; results re-rank per commit. The
  catalog is never shipped to the browser: the page serves the first page of
  matches from URL state, and `/api/finder/matches` answers every later change.
- **Match comparison.** Any result row expands into side-by-side charts for the
  traits that were chosen — flavor, effects, balance, yield, duration, height,
  odor, and ease — with the match on the left and the reference strain on the
  right. A chart-by-chart tile view compares all visible matches for one chosen
  trait at a time.
- **Strain pages.** `/strain/[breederSlug]/[strainSlug]` is prerendered per
  strain and records views and dwell from the browser. Each profile includes the
  identity header, media gallery, flavor and effects charts, sativa/indica
  balance, cultivation charts, reviews, and a "Strains Similar to …" section.
  The similar-strain section mirrors the finder's list/chart-by-chart switcher,
  comparing five similar strains against the profile strain (six cards total).
- **Opinion-backed charts.** The catalog keeps scalar summaries for ranking, but
  the profile and finder ridge charts read the individual approved opinion
  measurements at request time: perceived balance, duration, yield, and height.
  Balances use a Huber-weighted consensus to reduce outlier skew; Yield per Plant
  Indoors uses only indoor opinions, and Plant Height Indoors excludes outdoor
  opinions.
- **Source-backed catalog.** Qualifying source strains (at least five qualifying
  harvests) and all of their harvests are imported as `origin = 'legacy'`
  opinions by `../strainyard-importer`; imported and approved user opinions
  share the same weight. Catalog aggregates (`strains` columns and
  `strain_traits`) are refreshed by `refresh_strain_aggregates(strain_id)` when a
  sync changes a strain or a user review is approved. The aggregate height is
  indoor-only (migration `0010`).
- **Accounts and reviews.** Registration, sign-in (email/password or Google and
  Apple OAuth), review submission, and human moderation (see
  `docs/decisions.md`). Imported legacy rows feed catalog aggregates and charts
  but are not shown in the public reviews list; only approved member reviews are
  displayed there.

The home page is the finder itself. A first-time visitor has no history, so
showing recommendations would be pretending to know them.

### Notes on the implementation

- `proxy.ts` replaces middleware in this Next.js version and must stay
  stateless, so it only mints the cookie; the profile row is created on first
  use.
- View events are sent once, on page hide, with dwell and scroll depth. The
  client generates the idempotency key, so overlapping handlers cannot
  double-count.
- `/finder` reads `searchParams`, so its workspace streams inside `Suspense`
  while the static shell and heading prerender.
- Finder scoring (`lib/finder/scoring.ts`, `lib/finder/duration.ts`,
  `lib/finder/similarity.ts`) is pure and unit-tested on the server. It loads the
  whole catalog in memory, which is correct at the current catalog size (dozens
  of strains); scalar filters should move into SQL before the catalog grows into
  the thousands.
- The finder measures growth speed on one shared clock. Autoflower and
  photoperiod durations are different measurements in the catalog, so
  cross-type speed comparisons go through `weeksToHarvest` — see
  `docs/decisions.md` §5.

## Requirements

- Node.js 22+
- Docker (for PostgreSQL)

## Getting started

```bash
npm install
npm run db:up         # start PostgreSQL 16 on port 5434
npm run db:migrate    # apply db/migrations/*.sql
npm run db:smoke      # verify constraints, generated columns, triggers
npm run dev           # http://localhost:3000
```

The catalog is populated from the GrowDiaries source database by the standalone
importer at `../strainyard-importer`:

```bash
cd ../strainyard-importer && ./scripts/sync.sh
```

`/health` confirms the app can reach the database. `npm run test` runs the
finder unit tests; `npm run lint` is the TypeScript check.

### Open it via `localhost`, not `127.0.0.1`

In development these are different origins. Next.js blocks dev resources
(HMR, hydration) across origins, so opening `http://127.0.0.1:3000` while the
server advertises `localhost` makes client components look dead: pills do not
toggle, no view events are recorded. `allowedDevOrigins` in `next.config.ts`
now permits both, but `http://localhost:3000` is the reliable choice. A
production build has no such restriction.

## Database

- Local Postgres runs in Docker on **port 5434**. Port 5433 is intentionally
  unused by this app because the source SSH tunnel occupies it on this machine.
- Override the connection with `DATABASE_URL`; see `.env.example`.
- Migrations are hand-written SQL, applied once each and checksummed. Editing
  an applied migration fails by design — add a new file instead.
- `npm run db:reset` recreates the volume and re-applies all migrations; the
  catalog starts empty until the importer runs.
- **Catalog identity.** A strain is identified by its breeder slug and strain
  slug (`/strain/royal-queen-seeds/white-widow`), not a global slug. Breeders
  created without a code get a unique 2–6 uppercase code from a trigger.
- **Imported opinions.** Source harvests are stored in `strain_opinions` with
  `origin = 'legacy'`, `status = 'approved'`, `source_ref = diary_url`, and
  `source_author = grower`. User reviews use `origin = 'user'`. The importer
  reads and writes only `origin = 'legacy'` rows and never touches user data.
  Ratings are stored on a 1–5 scale (`rating = rating_raw / 2` when
  `rating_scale = 10`). Public community reviews return only approved
  `origin = 'user'` rows; legacy rows remain inputs to aggregates and charts.

## Conventions

- TypeScript everywhere; strict mode.
- Trait keys are language-neutral (`flavor:mint`, `effect:relaxed`).
- Metric units are canonical; imperial columns are generated.
- UGC text is stored in its original language, never pre-translated.
- The mockup's palette and type scale are carried into `app/globals.css` as
  theme tokens; Tailwind utilities use the `ink-`, `mist-`, and `leaf-` names.

See `docs/decisions.md` before changing anything structural.

## Mockup

The original mockup lives in `mockup/` and still runs on its own:

```bash
cd mockup && npm install && npm run dev
```

It is reference material, not part of the application build, and is excluded
from the root TypeScript project.
