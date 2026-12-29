# Mail-Chemistry — architecture audit and transformation plan

> Status: plan, not a delivered capability, except where a section records repository evidence
> with a date. Written 2026-12-28; Phase M1 implemented and verified the same day (Section 3).
> Sections 1.1 and 1.4 describe the repository before Phase M1. This document is the audit and
> migration plan requested before any potentially breaking change to the build or hosting target.

Mail-Chemistry is a free, open-source, browser-based interactive email troubleshooting game. The
transformation keeps the existing simulation engine, tests, tooling, and repository conventions, and
adds a mission campaign, XP progression, and a static-hosting path on top of them.

Constraints this plan keeps (from the product direction and `AGENTS.md`):

- Zero budget, solo maintainer; no new paid dependency or service.
- Keep Next.js, React, TypeScript, and pnpm unless an audit proves a concrete blocker.
- Static hosting with no runtime server for the core gameplay; no Cloudflare Workers dependency
  for the core gameplay.
- No accounts, database, or real email. Every result stays visibly simulated.
- Simulation rules stay independent of React and browser APIs.
- AGPL-3.0-or-later obligations stay intact (SPDX headers, §5(d) legal notices, §13 source link).

---

## 1. Current architecture audit

### 1.1 What exists and where

| Direction item | Current owner | State |
|---|---|---|
| Typed, declarative scenario/mission data | `src/lib/simulation/types.ts`, `scenarios.ts`, `challenge.ts`, `challenges.ts` | Exists. Challenges are declarative data validated by mechanical authoring rules (`challenge-rules.ts`) and outcome-coverage tests (`tests/unit/simulation/challenge-coverage.test.ts`) |
| Deterministic simulation engine | `src/lib/simulation/engine.ts` (`simulateFailover`) | Exists. Pure function; no React, no browser APIs, no I/O, no `Math.random()`; seeded randomness via `random.ts` |
| Deterministic outcome and safety rule | `src/lib/simulation/delivery-state.ts` | Exists. Single owner of the lifecycle mapping, the failover-safety predicate, and terminal statuses |
| Simulated event log | `src/lib/simulation/events.ts`, rendered by `src/features/playground/MessageTimeline.tsx` | Exists. Ordered, seeded, versioned event records |
| Player actions and controls | `src/features/playground/` (route, enablement, retry, breaker, profiles; gated per challenge) | Exists for the Free Lab and Incident Room |
| Status indicators and explanations | `SimulationResultPanel.tsx`, `run-labels.ts`, `ProviderMap.tsx` | Exists. Non-color status text, per-attempt explanations |
| Progression | `src/lib/simulation/challenge-progress.ts` (+ versioned format, storage adapter, `useChallengeProgress`) | Partial. Completions with points and replay keys exist; there is no XP total, no level, and no unlock gating |
| Persistence | `src/lib/storage/` (preferences, run history, challenge progress) | Exists. Three bounded, versioned, validated localStorage records; unreadable values are reported, not substituted |
| Product identity | `src/app/page.tsx`, `layout.tsx`, `src/lib/licensing/agpl.ts` | "Email Reliability Lab" branding; no Mail-Chemistry identity, no mission-first entry point (pre-Phase M1 state) |

### 1.2 Server-only feature audit for static hosting

Searched the whole `src/` tree on 2026-12-28:

- Server Actions, route handlers, middleware: **none**.
- Dynamic APIs (`cookies`, `headers`, `searchParams`, `revalidate`, `dynamic`): **none**.
- Runtime network requests (`fetch`): **none** in application code.
- `next/image`, image files, `public/` directory, bundled fonts: **none** — the UI is project CSS,
  so image-optimization constraints do not apply.
- Environment variables: **none** read by application code.
- Client/server split: `page.tsx` and `layout.tsx` are static server shells (metadata + legal
  notices); every interactive component is `"use client"`. State lives in `localStorage` through
  the bounded storage adapters.

**Verdict:** the application has no server-side feature that a static export would need to
replace. The only server behavior is the pre-render of one static route (`/`).

### 1.3 Build and hosting audit

The build is `vinext build` through `vite.config.js` with `@cloudflare/vite-plugin`, targeting
Cloudflare Workers (`wrangler.jsonc`, plan in `docs/deployment.md`); the current public hosting
target is Cloudflare Pages static export (Phase M3). vinext 1.0.0-beta.9 documents support for
`output: "export"`, `basePath`, and `trailingSlash`.

**Experiment (2026-12-28, uncommitted, reverted):** adding a temporary `next.config.mjs` with
`output: "export"` and running `pnpm build`:

- exited 0;
- pre-rendered the route to `dist/client/index.html` plus `404.html`, `_headers`, `index.txt`,
  and `_next/static/*` assets;
- emitted asset URLs as root-absolute paths (`/_next/...`);
- still emitted the Worker bundle in `dist/server/` (harmless for static hosting; a static
  deployment would upload only `dist/client/`).

**Configured and verified locally (2026-12-29):** `next.config.mjs` now carries
`output: "export"`, `trailingSlash: true`, and `images: { unoptimized: true }`. No `basePath` is set
because the chosen static target is Cloudflare Pages at the root of its `*.pages.dev` subdomain.
With that file in place:

- `pnpm build` exits 0, reports "Pre-rendering all routes (output: 'export')", and writes the export
  to `dist/client/` — `index.html`, `404.html` (plus the `404/index.html` trailing-slash variant),
  `_headers`, `index.txt`, and the hashed `_next/static/*` assets;
- the Worker bundle is still emitted to `dist/server/`, and its dry-run still validates (43 modules,
  "No bindings found");
- the exported HTML keeps the AGPL §5(d) legal notice and the §13 "Source code" link;
- the browser bundle contains no `process.env` reference and no secret;
- serving `dist/client/` with a local static server returned 200 for `/`, 200 for the CSS and JS
  assets, and 404 with the generated `404.html` for an unknown path;
- the full quality gates pass with the new configuration.

**What this proves:** a static export of the current app builds and serves locally today, with the
export shaped for Cloudflare Pages (`dist/client/`).
**What it does not prove:** a real Cloudflare Pages or GitHub Pages deployment (owner-authorized,
and the repository still has no commits), a `basePath` build for a GitHub Pages project site,
itch.io packaging (needs relative-path verification inside its iframe), and long-term behavior
across vinext beta upgrades. See `docs/deployment.md` for the Pages deployment workflows and
remaining owner steps.

### 1.4 Gaps between the direction and the repository

1. No mission campaign: the Incident Room presents challenges, not a mission list with briefing →
   actions → event log → completion flow.
2. No XP, level, or unlock gating; all challenges are always visible.
3. No Mail-Chemistry identity in the interface.
4. No static-hosting configuration or deployment evidence.
5. No single "play a mission" entry point for a first-time player.

---

## 2. Implementation plan

Phases are deliberately small. Each has acceptance criteria and is reviewable on its own. M1 is
the requested playable vertical slice; M2–M4 follow only after M1's gates are green.

### Phase M1 — Mission campaign vertical slice (pure data, progression, UI, identity)

New modules, all framework-independent unless noted:

- `src/lib/simulation/missions.ts` — the typed, declarative mission catalog. A mission is campaign
  data (`id`, `number`, `challengeId`) that **references an authored challenge by id**. The challenge
  catalog stays the single owner of simulation content, so a mission can never re-describe a
  scenario or re-derive an outcome. A validator reports every catalog problem at once.
- `src/lib/simulation/progression.ts` — pure XP/level/unlock rules:
  - XP is **derived** from recorded completions (sum of completion points for missions whose
    challenge stands as `completed`). There is no second stored progression record and no new
    storage key, so XP cannot drift from what the engine already recorded.
  - Level bands are declarative data with a pure resolver.
  - Mission status is `locked` / `available` / `completed` / `outdated`; the first mission is
    always unlocked, and a later mission unlocks only when the previous one is `completed`.
- `src/features/playground/MissionPanel.tsx` — the mission interface: XP and level summary, the
  mission list with status text (never color alone), mission briefing, the completion screen with
  points, XP total, and the engine's own explanation. The run itself uses the existing shared
  challenge machinery: the same engine, the same control gating, the same result panel and event
  timeline. Only one challenge is ever active; the panel that started it shows the active view.
- Identity: the interface presents Mail-Chemistry (hero brand, page metadata, legal-notice program
  name, footer). The AGPL notices, source link, and simulation labels stay intact.
- Tests: unit tests for the catalog and progression rules (including invalid input and every
  status transition) and integration tests for the mission flow (list, locked gating, start, run,
  completion screen, XP persistence through the existing challenge-progress record).

**Acceptance criteria (verified 2026-12-28; see the mission unit and integration tests and the
current status in Section 3):**

- [x] One complete mission is playable end to end: objective, initial state, meaningful actions,
      simulated event log, multiple outcomes, immediate feedback with an educational explanation,
      a completion screen, and an XP reward.
- [x] Missions run through the engine only; no new outcome logic outside `src/lib/simulation/`.
- [x] XP and unlocks are pure functions of recorded progress; clearing local data clears them.
- [x] Unit + integration tests cover success, invalid, and locked paths.
- [x] All quality gates pass (format, license, notices, lint, type-check, unit, integration,
      coverage, build).
- [x] Keyboard access, visible focus, non-color status, and reduced-motion behavior are preserved
      by reusing the established panel patterns.

**Risks and mitigations:**

- *Duplicate challenge content* — mitigated by referencing challenge ids; the mission catalog
  carries no scenario, route, or outcome data.
- *Two panels fighting over the active challenge* — mitigated by keeping one shared active
  challenge state and one owner of the active view.
- *XP as a second progression record* — avoided by deriving XP from existing completions.
- *Brand change breaking legal-notice tests* — the §5(d) content is asserted by tests; they are
  updated with the identity change so the obligations stay guarded.

### Phase M2 — More missions, mission-specific content

- Author new challenges as missions (new scenarios beyond the current three ideas), keeping the
  authoring rules, coverage enumeration, and scoring constraints.
- Extend the level bands as the XP pool grows.
- **Acceptance:** each new mission passes `challenge-rules` validation and the coverage suite;
  progress and unlocks behave with the larger catalog.

### Phase M3 — Static export and hosting (breaking-build phase: plan first, then migrate)

> **Status (2026-12-29):** the host selected for the first public deployment is Cloudflare Pages at
> the root of `*.pages.dev`, not a GitHub Pages project site. Step 1 is done without `basePath`
> (see `docs/deployment.md`). Step 2's separate `build:static` script is not needed because
> `pnpm build` is now the export build; the existing deploy workflows (`deploy-production.yml`,
> `deploy-staging.yml`) now build the export and upload `dist/client/` to Cloudflare Pages with
> `wrangler pages deploy` (production on push to `main` or manual dispatch, staging on push to
> `staging` or manual dispatch). No deployment has been run. Steps 3–4 and the deployed-site
> acceptance criteria remain open; the original steps below assumed GitHub Pages and are superseded
> by the Cloudflare Pages plan in `docs/deployment.md`.

Steps, in order, each reversible:

1. Add `next.config.mjs` with `output: "export"`, `trailingSlash: true`, `images.unoptimized`,
   and `basePath` for the GitHub Pages project site; verify the Workers build either still works
   or is explicitly retired per the owner's hosting decision.
2. Add a static-build script (e.g. `build:static`) and a GitHub Actions Pages deployment workflow
   (owner-authorized to enable).
3. Verify the export in a real browser: missions, Free Lab, run history, challenge progress,
   reduced motion, and the AGPL notices, served from the base path.
4. itch.io (optional secondary): package the export as a zip, verify paths and localStorage inside
   the itch.io iframe (storage partitioning is a known risk; localStorage is best-effort there).

**Acceptance criteria:**

- [ ] A production export is built and served locally from the target base path before any claim
      of compatibility.
- [ ] Cloudflare Pages deployment verified by the owner; the AGPL §13 source link and §5(d) notices
      appear on the deployed site.
- [ ] No runtime server, no accounts, no telemetry introduced.
- [ ] `docs/deployment.md` updated or superseded by the static plan; rollback path documented.

**Risks and mitigations:**

- *vinext beta regressions in export support* — pin the version (already done); keep the Workers
  plan documented as a fallback.
- *Asset paths under a base path* — `basePath` is supported; step 3 verifies it in a browser.
- *itch.io iframe storage* — disclose that progression may not persist on every browser; the game
  stays fully playable without persistence.
- *Two hosting targets* — only one is primary; the other is optional and must not shape the core
  architecture.

### Phase M4 — Game feel and polish (only after M3 evidence)

- Optional flow animation with `prefers-reduced-motion` fallback (no information carried by
  motion), following `ACCESSIBILITY.md` re-review.
- Sound/haptics only if asset-free and license-clean; any added asset is recorded in
  `THIRD_PARTY_NOTICES.md`.

### Explicitly out of scope for this transformation

Real email, accounts, databases, paid APIs, telemetry, executable scenario plugins, and any
feature that would move the failover-safety rule out of `delivery-state.ts`.

---

## 3. Current status

- Phase M1: implemented and verified on 2026-12-28 by the mission unit and integration tests and
  the full quality-gate run. Delivered modules: `missions.ts`, `progression.ts`,
  `ChallengeBriefing.tsx`, `MissionPanel.tsx`, the `Playground.tsx` wiring, and the Mail-Chemistry
  interface identity.
- Phase M2: not started.
- Phase M3: static export configured on 2026-12-29 (`next.config.mjs`) for Cloudflare Pages and
  verified locally (Section 1.3): `pnpm build` writes the export to `dist/client/`, a local static
  server serves `/` (200), an unknown path (404 with `404.html`), and the hashed assets (200); the
  AGPL notices survive in the exported HTML; the Workers bundle still dry-run validates; and the
  full quality gates pass. The deploy workflows now target Cloudflare Pages (`wrangler pages
  deploy`) instead of Workers. No deployment or remote change was performed. Not yet verified: a
  real Pages deployment, a `basePath` build for a GitHub Pages project site, and itch.io packaging.
- Phase M4: not started.
