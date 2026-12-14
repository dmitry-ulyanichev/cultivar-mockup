# StrainYard — Session Handoff

**Written:** 2026-12-14
**Purpose:** carry context into a fresh session so no decisions are rediscovered.

Read this first, then `docs/decisions.md` and `docs/data-model.md`.

---

## Where things stand

A working vertical slice exists: **anonymous identity → event ingest → seed finder → strain pages**, on Next.js 16 (App Router, Turbopack, Cache Components) + PostgreSQL 16 in Docker.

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
- Finder scoring (`lib/finder/scoring.ts`) is pure, unit-tested, and explainable: every result carries per-trait scores. It loads the whole catalog in memory — fine at 46 strains, move scalar filters to SQL before thousands.

## Naming

The product is **StrainYard** (strainyard.com). Repo dir is `strainyard`. Note that **"cultivar(s)" is also a common noun** used in the mockup ("36 breeder cultivars"); do not mass-rename it to StrainYard.

## Two things the next session must not lose

### 1. UI gap is deliberate, and must be addressed incrementally

The current screens are data-flow proofs. They are **not** the target design. The mockup in `mockup/` holds the real UX intent and should be treated as the specification for look and interaction.

The risk is treating the mockup as a coat of paint to apply at the end — that becomes a big-bang rewrite. The approach should be **one screen at a time**, porting the mockup's component structure while keeping it wired to real data.

There is a real product decision to make here: the mockup implies **instant client-side ranking**, while the current finder is **server-rendered with URL state**. Reconcile that explicitly before porting the finder UI, not after.

### 2. Next increment: finder events

Agreed next step: emit `finder_started` and `finder_criterion_added` when criteria are applied. This exercises the existing ingest path and starts producing the trait-affinity data everything downstream depends on. It is the smallest useful slice.

After that: opinion submission (review → `pending` → promotion of a finder draft), which is the largest untested part of the schema.

## Open decisions (from docs/decisions.md)

Strike expiry, human sampling rates, reviewer SLAs, D-tier visibility default on public rankings, notification aggregation, recommendations algorithm, tier labels, and whether notifications need email delivery.

## Known limitations, stated plainly

- Rate limiting is per-process memory — not a security boundary, replace before scaling.
- Finder scores the whole catalog in memory.
- No authentication yet; profiles are anonymous-only. Registration, claim, and merge are designed but unbuilt.
- Avoid-constraint warnings are unimplemented (needs populated opinions).
- Nothing is committed to git yet; the tree holds staged and unstaged work.
