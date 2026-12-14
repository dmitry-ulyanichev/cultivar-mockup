# StrainYard

Data-first cannabis seed discovery and strain comparison for home growers.

This repository started as a design mockup and is now becoming the real
application. The mockup is preserved in `mockup/`.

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

## What is built so far

- **Anonymous identity.** `proxy.ts` mints an httpOnly `cultivar_profile`
  cookie on first visit. The profile row is created lazily; registration will
  later claim or merge it.
- **Event ingest.** `POST /api/events` validates the payload, resolves the
  profile from the cookie, creates a server-side session, and writes the event
  and its `profile_strain_signals` projection in one transaction. Duplicate
  `viewId`s are ignored atomically.
- **Seed finder.** `/finder` ranks the catalog from URL criteria on the server.
  Every result carries a per-trait score breakdown. The client never computes
  a match.
- **Strain pages.** `/strain/[legacyId]` is prerendered per strain and records
  views and dwell from the browser.

### Notes on the first slice

- `proxy.ts` replaces middleware in this Next.js version and must stay
  stateless, so it only mints the cookie; the profile row is created on first
  use.
- View events are sent once, on page hide, with dwell and scroll depth. The
  client generates the idempotency key, so overlapping handlers cannot
  double-count.
- `/finder` reads `searchParams`, so its workspace streams inside `Suspense`
  while the static shell and heading prerender.
- The finder scores the whole catalog in memory. That is correct at this size
  (46 strains); scalar filters should move into SQL before the catalog grows
  into the thousands.

## Requirements

- Node.js 22+
- Docker (for PostgreSQL)

## Getting started

```bash
npm install
npm run db:up         # start PostgreSQL 16 on port 5434
npm run db:migrate    # apply db/migrations/*.sql
npm run db:seed       # import the catalog from mockup/
npm run db:smoke      # verify constraints, generated columns, triggers
npm run dev           # http://localhost:3000
```

`/health` confirms the app can reach the database. `npm run test` runs the
scoring unit tests.

### Open it via `localhost`, not `127.0.0.1`

In development these are different origins. Next.js blocks dev resources
(HMR, hydration) across origins, so opening `http://127.0.0.1:3000` while the
server advertises `localhost` makes client components look dead: pills do not
toggle, no view events are recorded. `allowedDevOrigins` in `next.config.ts`
now permits both, but `http://localhost:3000` is the reliable choice. A
production build has no such restriction.


## Database

- Local Postgres runs in Docker on **port 5434**. Port 5433 is intentionally
  unused because an unrelated SSH tunnel occupies it on this machine.
- Override the connection with `DATABASE_URL`; see `.env.example`.
- Migrations are hand-written SQL, applied once each and checksummed. Editing
  an applied migration fails by design — add a new file instead.
- `npm run db:reset` recreates the volume and re-applies all migrations.

## Conventions

- TypeScript everywhere; strict mode.
- Trait keys are language-neutral (`flavor:mint`, `effect:relaxed`).
- Metric units are canonical; imperial columns are generated.
- UGC text is stored in its original language, never pre-translated.

See `docs/decisions.md` before changing anything structural.

## Mockup

The original mockup lives in `mockup/` and still runs on its own:

```bash
cd mockup && npm install && npm run dev
```

It is reference material, not part of the application build, and is excluded
from the root TypeScript project.

