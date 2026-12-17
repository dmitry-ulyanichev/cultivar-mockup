# StrainYard — Session Handoff

**Written:** 2026-12-16
**Purpose:** carry context into a fresh session so no decisions are rediscovered.

Read this first, then `docs/decisions.md` and `docs/data-model.md`.

---

## Where things stand

A working vertical slice exists: **anonymous identity → event ingest → strain finder → match comparison → strain pages**, plus **accounts and reviewed submissions**, on Next.js 16 (App Router, Turbopack, Cache Components) + PostgreSQL 16 in Docker.

The finder is now a port of the mockup's conversational flow, wired to real data rather than the mockup's in-memory catalog. It is the current focus and the area most recently changed.

Verified commands (all green): `db:reset`, `db:seed`, `db:smoke`, `lint`, `test`, `build`.

## Run it

```bash
npm run db:up      # Postgres on port 5434
npm run dev        # open http://localhost:3000 — NOT 127.0.0.1
```

Use `localhost`. Next.js blocks dev resources across origins; despite `allowedDevOrigins` now permitting both, `localhost` is the one the server advertises. Opening `127.0.0.1` previously broke hydration silently.

## Architecture facts worth not relearning

- `proxy.ts` (Next 16's renamed middleware) mints an httpOnly `strainyard_profile` cookie and forwards it as `x-strainyard-profile` so the first render sees it. It does **no** DB work.
- `lib/identity.ts` creates the profile row lazily. `lib/session.ts` creates a server-side session; cookie writes only work in route handlers/actions.
- `POST /api/events` validates with Zod, rate-limits per profile in memory, and writes event + projection in one transaction.
- **Idempotency is atomic**: the event insert uses a `returning` CTE, and the projection only updates when a row was actually inserted. Duplicate `viewId`s must not increment counts.
- Tracker sends **one** event on hide (`pagehide` / `visibilitychange` / unmount), never on mount. Unmount flushes are skipped under 1s to survive React Strict Mode's mount→cleanup→mount.
- `params` and `searchParams` must be read **inside Suspense**, or Next 16 raises insights and drops the instant-navigation shell. Both the finder and strain page follow this.
- Catalog reads used in rendering are wrapped in `use cache` (`lib/catalog-cache.ts`), tagged `catalog`. `lib/catalog.ts` stays free of `use cache` because CLI scripts import it.

## The finder, as built

The module most likely to be worked on next, so its shape is worth stating precisely.

- **Server ranks, client asks.** `/finder` renders the first page from URL state; `/api/finder/matches` answers every later change. The catalog never reaches the browser. `/api/finder/strains` serves the reference picker's suggestions.
- **Pure scoring.** `lib/finder/scoring.ts` (criteria → 0..1 scores, blended with `similarity.ts` when a reference exists), `lib/finder/duration.ts` (the two growth clocks), `lib/finder/charts.ts` (chart vocabulary and row highlights), `lib/finder/options.ts` (questions, choices, URL parsing). All unit-tested; `npm run test` covers them.
- **Seed type is a filter, not a score.** Autoflower and Photoperiod are mutually exclusive and applied before scoring. Both at once means "either type", not an empty set.
- **Two growth clocks.** Autoflower `duration_weeks` is seed-to-harvest; photoperiod's is flowering only. Cross-type speed comparisons go through `weeksToHarvest` (+4-week veg floor). Charts keep each type's own metric and share an axis only within one metric.
- **Charts** live in `app/finder/charts/`: flavor pies, effects radar, balance ridge, ease stacked bar, duration ridge, grow-metric ridge (yield g/plant, height cm), odor stacked bar. Each is a port of the corresponding mockup component, reduced to the data the catalog actually holds and labelled accordingly. Charts render in fixed groups (flavor/effects; balance/yield/duration/height; odor/ease), side by side without a reference and stacked per group with one. Flavor notes below 3% fold into "Other" (named flavors are not capped); the flavor chart uses container queries to keep its pie centred on the effects dial and let a growing legend wrap below or grow downward without moving the chart centre. Effects balance, yield, duration and height share ridge geometry; the balance pair carries the shared ridge legend.
- **One question at a time.** A pill commits directly or opens a short follow-up. A follow-up is skipped when its answer is already known (choosing a seed type first settles "Fast growing", "High yield" or "Compact height").
- **Yield and height are levelled across seed types.** Both are stored in one unit (`yield_outdoor_g_plant`, `height_cm`), so charts share an axis; ranking and highlights apply the parity factor in `lib/finder/grow.ts` (see `docs/decisions.md` §5.5).

## Naming

The product is **StrainYard** (strainyard.com). Repo dir is `strainyard`. The identity cookie and legacy references are `strainyard_*`. Note that **"cultivar(s)" is also a common noun** used in the mockup ("36 breeder cultivars"); do not mass-rename it to StrainYard.

## What the mockup still owns

The mockup in `mockup/` remains the specification for look and interaction. Two deliberate divergences exist and are not bugs:

- The mockup ranks on the client; this app ranks on the server (see `docs/decisions.md` §5.1).
- The mockup draws distribution ridges from per-vote data; the catalog stores one median per strain, so the ridges here are synthesized around it and their hover text says so.

Port the rest screen by screen, keeping each screen wired to real data rather than doing a single big-bang styling pass.

## Next increments

1. **Opinion submission** — review → `pending` → promotion of a finder draft. The largest untested part of the schema.
2. **Personalization** — the affinity projections are written but not read back.

## Open decisions (from docs/decisions.md)

Strike expiry, human sampling rates, reviewer SLAs, D-tier visibility default on public rankings, notification aggregation, recommendations algorithm, tier labels, and whether notifications need email delivery.

## Known limitations, stated plainly

- Rate limiting is per-process memory — not a security boundary, replace before scaling.
- Finder scores the whole catalog in memory.
- The finder's match floor is a hard-coded 70%; it is a product choice that should become tunable.
- The seed-type lean and the 4-week veg floor are calibrated against 46 strains and are expected to be retuned.
- Avoid-constraint warnings are unimplemented (needs populated opinions).
- Strain-page review lists and the account area are functional but not yet ported to the mockup's design.
