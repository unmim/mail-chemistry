# Mail-Chemistry

**Troubleshoot email delivery, one mission at a time — by simulation, never by sending real email.**

Mail-Chemistry is a free, open-source, browser-based simulator for learning how email delivery fails
and recovers. Work through short troubleshooting missions or experiment in the Free Lab with
fictional providers to see when failover is safe, why ambiguous outcomes must stop a route, and how
retries, rate limits, and circuit breakers interact. Every result is simulated — nothing is sent to
real providers.

It is local-first: players work through a mission campaign of guided email incidents, earn XP and
campaign levels from their completions, and can open the Free Lab at any time to explore the same
deterministic simulator by hand. The repository, package name (`mail-chemistry`), browser storage
keys (`mail-chemistry.*`), and source links use Mail-Chemistry; the license is AGPL-3.0-or-later.

> **Simulation only:** Mail-Chemistry does not send email, connect to email providers, or report
> real delivery status. Every result shown in the app is explicitly labeled as simulated.

The Mail-Chemistry transformation plan — architecture audit, static-export audit, and the phased
roadmap (mission campaign, more missions, static hosting, polish) — lives in
[`docs/mail-chemistry-plan.md`](docs/mail-chemistry-plan.md). A static export is configured
(`next.config.mjs`) and has been verified locally against the Cloudflare Pages layout: `pnpm build`
writes the site to `dist/client/`, which serves correctly from a local static server. Nothing has
been deployed or published yet; see [`docs/deployment.md`](docs/deployment.md) for the Cloudflare
Pages deployment workflows and the remaining owner steps.

## Why this exists

Email delivery can fail in several materially different ways. A provider may reject a message
before accepting it, accept it without confirming delivery, fail delivery after accepting, time
out, become unavailable, or return an ambiguous response. Treating all failures as interchangeable
can lead to duplicate email, hidden delivery gaps, and misleading operational dashboards.

Mail-Chemistry makes those decisions visible with small deterministic scenarios. Users can change
provider order, disable providers, run a scenario repeatedly, and inspect exactly why the engine
continued or stopped.

## Goals

- Work in a browser without registration or an API key.
- Run entirely on free and open-source tooling.
- Keep the core simulation deterministic and independently testable.
- Explain provider selection, attempt history, and failover decisions in plain language.
- Store only optional, non-sensitive preferences in the browser.
- Establish a safe foundation for possible real-provider and AI-assisted features later.

The longer-term product direction is an **Email Reliability Lab**: a freeform sandbox, handcrafted
incident challenges, and a contextual learning layer. **Mail-Chemistry** presents that lab as a
mission campaign with XP progression. The public transformation plan and current status are in
[`docs/mail-chemistry-plan.md`](docs/mail-chemistry-plan.md).

## Current capabilities

This repository is a **functional simulation prototype and engineering foundation**, not yet the
complete Email Reliability Lab.

Implemented today:

- A small set of clearly simulated email providers.
- Provider enable/disable controls and adjustable priority.
- An explicit delivery lifecycle that separates rejection before acceptance, provider acceptance,
  confirmed delivery, delivery failure, and an unknown outcome.
- Deterministic scenarios covering confirmed delivery, acceptance without confirmation, safe
  fallback, total rejection, provider unavailability, timeout, ambiguous acceptance, and delivery
  failure after acceptance.
- A seeded simulation run: the same seed always reproduces the same attempts and explanations, and
  one scenario models a provider that usually rejects but sometimes times out.
- Provider behavior models: each fictional provider has an availability, a reliability, a failure
  mix, a latency range, a rate limit, and a quota, and a behavior-resolved scenario resolves the
  outcome of every attempt from that profile against the seed.
- A retry policy: a bounded retry limit, a simulated backoff, and a seeded jitter, so a route can
  repeat a provider under a visible rule. An ambiguous result still stops the route unless the run
  explicitly allows an idempotency-protected retry against a provider that declares idempotency
  support.
- A circuit breaker: after a configurable number of consecutive failures a provider's circuit
  opens and the route stops retrying it, and once the recovery timeout has passed the engine may
  send a single recovery probe. A successful probe closes the circuit again. The breaker only reacts
  to definitive failures, so it never turns an ambiguous result into a fallback.
- An ordered event record of every run — start, skipped providers, attempts, decisions, scheduled
  retries, circuit transitions, and the terminal status — with the engine version, scenario version,
  and seed attached to the result.
- Attempt history with simulated outcome, delivery state, failure category, simulated response
  time, total simulated latency, the attempt number within the provider, the circuit state the
  attempt ran in, and the failover decision.
- Beginner starting points: four one-click setups that bundle a scenario, a route, a seed, and the
  one idea the run teaches, so a first-time user can reach a meaningful simulation without reading
  the documentation.
- An advanced mode that reveals the seed, the retry policy, the circuit breaker, and each
  provider's own behavior profile. The interface remembers which depth you chose.
- A provider profile editor: the reachability, the delivery confirmation rate, the latency range,
  the rate limit, the quota, and the failure mix of each simulated provider. An edited profile
  changes how the simulated provider behaves and nothing else — the failover safety rule stays
  exactly as it was, and a value the engine cannot use is an explicit error rather than a silently
  substituted default.
- A visual route map: every provider in priority order, with a health indicator that says whether
  the last run skipped it, never reached it, failed definitively, confirmed a simulated delivery, or
  left the outcome unknown.
- An ordered message-flow timeline: the engine's own event list turned into readable steps, from
  the start of the run to the terminal outcome, including every scheduled retry and every circuit
  transition.
- A named run history: keep a run under a name, list what you kept, replay a kept run to see the
  engine reproduce the same simulated outcome, and compare two kept runs side by side. A kept run
  records the configuration it used and the result the engine produced — never a recipient, a
  message, or a credential.
- A contextual inline glossary: a term the interface uses without explaining it — *seed*, *retry*,
  *idempotency key*, *circuit breaker*, *rate limit*, *quota*, *failure mix*, *latency*,
  *reachability*, *delivery confirmation rate*, *ambiguous outcome*, *provider acceptance*,
  *failover*, *fallback provider*, *priority* — reveals its definition where you meet it. Every
  definition says what the word means in general and what it means inside this playground.
- Safe stopping whenever acceptance occurred or is unknown, so no result implies a duplicate-safe
  retry.
- Versioned document formats for a scenario, for a recorded run, for the named run history, and for
  an Incident Room challenge. Each document names its format and its format version, every field is
  validated against a bounded schema before it is accepted, and the same input always produces the
  same canonical document.
- A challenge schema for the Incident Room: a challenge carries a learning objective, a premise, a
  scenario, a route, a seed, the controls the learner may use, the simulation rules they have to
  know, the outcomes that count, a trade-off explanation, and an optional score and hints. The
  authoring rules are checked mechanically, so a challenge that scores a run which failed over after
  an acceptance or an ambiguous result, or whose policies the engine would reject, is an explicit
  error.
- An Incident Room with guided challenges: a challenge loads a route into the same Free Lab
  simulation, fixes the scenario it names, withholds the controls it does not allow, and scores the
  engine's own result against the outcomes the challenge describes. The primary-outage incident
  teaches that a provider which fails before accepting the message leaves the route free to move
  on; the rate-limiting incident teaches that a throttle is a refusal — safe to fail over from —
  and that retrying into a throttle usually buys nothing; the ambiguous-timeout incident teaches
  that an unknown result is not a failure, so the route must stop rather than risk a duplicate
  delivery. Every authored outcome is checked against every run the challenge's allowed controls can
  reach, so a safe run can never earn no points, and a score may only reward a run that did not lose
  the message. A local progression records the challenges you completed, reports the ones whose
  content changed since, and never changes what a challenge does. A challenge never changes an
  executable rule of the engine, and it carries no recipient, message, or credential.
- A Mail-Chemistry mission campaign: three missions drawn from the authored Incident Room
  challenges (`primary-outage`, `primary-throttle`, and `primary-timeout`), unlocked in order so a
  later mission opens only once the previous one stands completed against its current content.
  Campaign XP and levels are derived from the completions already kept in this browser — there is no
  second progress record — and clearing local data clears XP and unlocks with it. A mission runs
  through the same engine, shared briefing, gated controls, and result panels as its challenge, and
  the panel that started a challenge owns the active view.
- Optional local scenario files: export the active simulated scenario as a canonical
  `mail-chemistry.scenario` JSON document, and import a scenario file through the strict bounded
  reader. A malformed, oversized, duplicate-key, future-version, or foreign file is rejected with an
  explicit error and changes nothing. An imported scenario stays in browser memory only — never in
  preferences, kept runs, or local storage — and the interface says files stay in the browser, are
  read as simulated data, and never contact a server or provider. There is no hosted community
  scenario catalog or sharing service.
- Optional local persistence for provider priority, enablement, scenario selection, the run seed, the
  retry and circuit-breaker settings, the chosen interface depth, an edited provider profile, the
  named run history, and the completed Incident Room challenges. Kept runs live only in this
  browser's same-origin local storage, are disclosed as such in the run-history panel, and can be
  removed one at a time or cleared together.
- A control to clear Mail-Chemistry's local preferences, kept runs, and challenge progress.
- An Understand layer: eight reliability concepts — the primary provider and its fallbacks, what a
  provider actually promises, retries and backoff, rate limits and quotas, circuit breakers,
  idempotency and the duplicate-send risk, ambiguous outcomes, and at-least-once versus exactly-once
  delivery. Each concept explains what the idea means in real email delivery and what this
  playground models, and the deeper text is progressively disclosed. Contextual links open the
  concept from the route panel, the retry and circuit controls, the profile editor, the result
  panel, and the Incident Room. The layer is reference material: it changes no rule of the engine, no
  challenge, and no run.
- Diagrams of the three mechanics — the route's fallback chain, the delivery lifecycle, and the
  retry and circuit behavior — inside the concept that teaches each one. They are drawn with
  semantic HTML, not an image, so they read the same to a screen reader, to a narrow viewport, and
  to a browser with no graphics, and no part of them depends on colour.
- Checked technical references behind every concept: published IETF standards, engineering guides,
  and one provider's own documentation of idempotent requests. Each reference says what it supports,
  and the interface never fetches anything at runtime.
- Educator guides for the Incident Room challenges: each guide carries open discussion prompts with
  what to listen for, and a reproducible scenario reference — the scenario, seed, starting route,
  pinned policies, allowed controls, expected outcome, and deterministic replay key — derived from
  the challenge catalog so it cannot drift from the challenge it describes. The guides are
  progressively disclosed static reference text; they change no rule, challenge, or run, and every
  outcome they describe is simulated.
- A laboratory workbench layout: the starting points and the Incident Room sit beside a launch
  column with the scenario selector and the run, reset, and clear actions, and the cards flow into
  an adaptive grid. A short settle animation reveals a result and the message flow, and reduced
  motion removes it completely.
- Responsive, keyboard-accessible controls and non-color status labels.
- Unit and component/integration tests, plus an on-demand Stryker mutation-testing setup for the
  core simulation rules.

Not implemented today:

- Real email sending or provider API requests.
- Provider credentials, API keys, webhooks, or message-content storage.
- User accounts, a database, billing, or organizations.
- AI-assisted composition or a server-side AI integration.
- A hosted or public deployment. The production build is a static export in `dist/client/` for
  Cloudflare Pages (see [`docs/deployment.md`](docs/deployment.md)), and the Pages deployment
  workflows cannot deploy until the owner creates the Cloudflare Pages projects and configures the
  GitHub environment secrets. No deployment has been performed and no hosted service exists.
- An SMTP protocol simulator or email-authentication scenarios for SPF, DKIM, or DMARC. The current
  simulator models delivery reliability and failover, not the SMTP wire protocol or authentication
  checks.
- Mail-Chemistry campaign phases beyond the M1 vertical slice (more missions, public static
  hosting, and game-feel polish), and community sharing or moderation of scenario files.

## Technology stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 App Router |
| Build runtime | vinext 1.0.0-beta.9 with `@cloudflare/vite-plugin` |
| Hosting | Cloudflare Pages static export via GitHub Actions |
| Language | TypeScript 5.8+ (strict) |
| Package manager | pnpm 11.1.3 |
| Styling | Tailwind CSS 4 and project CSS |
| Tests | Vitest 4, Testing Library, jsdom |
| Mutation | StrykerJS 10 (`@stryker-mutator/vitest-runner`), on demand |
| Quality | ESLint 9, Prettier 3 |
| CI | GitHub Actions |

The stack excludes authentication, database, billing, production delivery, and integration
features.

## Prerequisites

- Node.js 22.22.2+, 24.15.0+, or 26+. Node.js 24.15.0+ is recommended.
- pnpm 11.1.3, preferably selected through Corepack.
- A modern browser for the playground UI.

Enable Corepack and select the repository's pinned pnpm version if needed:

```bash
corepack enable
corepack prepare pnpm@11.1.3 --activate
```

## Installation

From the Mail-Chemistry root:

```bash
pnpm install --frozen-lockfile
```

For a normal dependency update after the lockfile already exists, use `pnpm install`. Do not use
`--force`, recreate the shared pnpm store, or copy dependencies from another project as a substitute
for a normal install.

## Local development

```bash
pnpm dev
```

Open the URL printed by the development server (normally `http://localhost:3000`). The app requires
no account, database, secret, environment file, or external service.

## Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | Start the vinext development server |
| `pnpm build` | Create the production Cloudflare-compatible build |
| `pnpm start` | Start the built application locally |
| `pnpm check` | Run strict TypeScript type-checking |
| `pnpm lint` | Run ESLint |
| `pnpm format` | Format supported files with Prettier |
| `pnpm format:check` | Verify formatting without rewriting files |
| `pnpm check:license` | Verify every source file carries the AGPL SPDX notice |
| `pnpm notices:generate` | Regenerate the third-party dependency license inventory |
| `pnpm notices:check` | Verify the committed dependency license inventory is current |
| `pnpm test` | Run the unit and component/integration Vitest suite |
| `pnpm test:unit` | Run only unit tests |
| `pnpm test:integration` | Run only component/integration tests |
| `pnpm test:coverage` | Run tests with the coverage gate |
| `pnpm test:mutation` | Run the focused Stryker mutation baseline (on demand, not a CI gate) |

Mutation testing is a separate engineering check for test adequacy, not part of the normal test
suite or CI yet. `pnpm run test:mutation` mutates the configured core simulation modules using
their dedicated unit tests and writes HTML and JSON reports to `reports/mutation/` (ignored by Git).
For a single module, pass `--mutate` and `--testFiles` to Stryker, for example:

```bash
pnpm exec stryker run --mutate src/lib/simulation/random.ts --testFiles tests/unit/simulation/random.test.ts
```

Broaden a run by pointing `--mutate` and `--testFiles` at wider globs when a change crosses modules.
Stryker is configured with `ignoreStatic: true` because the installed Vitest runner does not
reliably reload module-level state for static mutants; ignored static mutants are reported
separately. See [`AGENTS.md`](AGENTS.md#mutation-testing-and-test-adequacy) for the classification
rules and workflow.

## Continuous integration and deployment

GitHub Actions workflows live in `.github/workflows/`:

| Workflow | Trigger | Purpose |
|---|---|---|
| `ci.yml` | Pull requests to `staging`/`main`, and pushes to both | The full quality-gate suite: formatting, AGPL source notices, third-party notices, lint, typecheck, a production-dependency audit, unit and integration tests, the coverage gate, and the production build. |
| `deploy-staging.yml` | Push to `staging`, or manual dispatch | Re-runs the gates, then deploys the static export in `dist/client/` to the Cloudflare Pages project `mail-chemistry-staging` through the `staging` GitHub environment and smoke-checks `STAGING_URL` when set. |
| `deploy-production.yml` | Push to `main`, or manual dispatch | Re-runs the gates, then deploys the static export in `dist/client/` to the Cloudflare Pages project `mail-chemistry` through the `production` GitHub environment (a required reviewer there is recommended) and smoke-checks `PRODUCTION_URL` when set. |
| `mutation.yml` | Manual dispatch only | Runs the focused Stryker mutation baseline and publishes the report as a workflow artifact. Not a CI gate. |

The production build (`pnpm build`) emits a static export to `dist/client/`, which both deploy
workflows upload to separate Cloudflare Pages Direct Upload projects with `wrangler pages deploy`
(see [`docs/deployment.md`](docs/deployment.md)). Pushing `main` runs `ci.yml` and
`deploy-production.yml`; pushing `staging` runs `ci.yml` and `deploy-staging.yml`. The Pages
projects are not Git-connected, so Cloudflare does not run a separate build. The same build still
emits the Workers bundle to `dist/server/`, kept only as a documented manual fallback.

No deployment happens by itself: the deploy workflows cannot publish until the repository owner
creates the two Cloudflare Pages projects and the `staging` and `production` GitHub environments
with a Cloudflare API token (Cloudflare Pages Edit permission) and account ID, as described in
[`docs/deployment.md`](docs/deployment.md). Pull requests — including those from forks and
Dependabot — run the read-only CI gates and never reach a secret. Third-party actions are pinned to
full commit SHAs and kept current by Dependabot.

## Architecture overview

```text
src/
├── app/                    # Next.js route and global presentation
├── features/playground/    # Client-side playground orchestration
└── lib/
    ├── licensing/          # AGPL legal-notice content for the interactive interface
    ├── providers/          # Simulated provider capability catalog and behavior profiles
    ├── simulation/         # Pure domain types, lifecycle, scenarios, validation, engine, events, and document formats
    └── storage/            # Validated local, non-sensitive preference persistence

tests/
├── unit/                   # Pure domain tests
└── integration/            # UI and simulation interaction tests
```

The simulation engine is a pure module. It does not import React, use browser APIs, perform I/O, or
send network requests. It never calls `Math.random()`: every random decision is drawn from an
injected, seeded source, so the same inputs and seed reproduce the same attempts and explanations.
A provider's availability, reliability, failure mix, latency, rate limit, and quota are resolved
against that same seeded source, so a behavior-driven run is reproducible as well, and the retry
jitter is part of the seeded record. The circuit breaker advances with the simulated clock, so its
transitions are deterministic too. The scenario, run-record, run-history, and challenge document
formats live in the same pure module and read their input as untrusted data. The UI calls the engine
and renders its typed result. Local storage is isolated behind a small abstraction that validates
restored values.

## Security and privacy

Mail-Chemistry is designed to collect as little as possible:

- No account, email address, recipient list, or message content is collected.
- No provider API calls occur, so provider credentials are not needed.
- Browser storage is same-origin and may be accessible to other scripts on that origin. Mail-Chemistry
  stores only validated provider order, enablement, selected scenario, the run seed, the retry
  and circuit-breaker settings, the chosen interface depth, an edited provider profile, the named
  run history, and the completed Incident Room challenges (from which campaign XP and unlocks are
  derived).
- Credentials and secrets must never be added to localStorage, IndexedDB, source code, logs, or
  committed fixtures.
- External data must be validated and bounded before use.
- Report suspected vulnerabilities privately as described in [`SECURITY.md`](SECURITY.md); do not
  open a public issue for a vulnerability. The policy records that GitHub private vulnerability
  reporting must be verified as enabled by the repository owner before the project relies on it.
- A future real-provider integration requires explicit review of authentication, CORS, abuse
  prevention, secret handling, idempotency, and reconciliation before implementation.

Use **Clear local data** to remove Mail-Chemistry's local preferences, kept runs, and challenge
progress (including campaign XP and unlocks). This does not clear unrelated storage belonging to
other applications on the same origin.

## Project status and roadmap

Mail-Chemistry is an early, pre-release project. No tagged public release or hosted deployment has
been published. The current build combines the simulation foundation with the first
Mail-Chemistry playable slice (the mission campaign). It is not a production email failover
service, and no public deployment is implied.

The **Current capabilities** list above is the reference for what the current build implements and
what it does not. Further missions, deploying the configured static export, and game-feel polish
are tracked in [`docs/mail-chemistry-plan.md`](docs/mail-chemistry-plan.md); those later phases are
not part of the current build.

Public project documentation:

- [`ACCESSIBILITY.md`](ACCESSIBILITY.md) — the accessibility statement, verification scope, and known
  limitations.
- [`docs/document-formats.md`](docs/document-formats.md) — canonical versioned document formats,
  bounds, schemas, and fixtures.
- [`docs/browser-storage-threat-model.md`](docs/browser-storage-threat-model.md) — stored-data
  inventory and the scenario-file import boundary.
- [`docs/scenario-authoring.md`](docs/scenario-authoring.md) — scenario and challenge authoring
  rules.
- [`docs/deployment.md`](docs/deployment.md) — the free-tier Cloudflare Pages deployment and
  rollback plan, including the GitHub Actions workflows (not a deployment record).
- [`docs/mail-chemistry-plan.md`](docs/mail-chemistry-plan.md) — architecture audit, transformation
  plan, and current phase status.

## Contributing

The project license is settled (AGPL-3.0-or-later) and accepted contributions are licensed
**inbound = outbound**, with no CLA and no DCO sign-off. The full policy is in
[`CONTRIBUTING.md`](CONTRIBUTING.md).

Bug reports, feature ideas, and beta feedback are welcome through the public GitHub issue templates
in [`.github/ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE), including a lightweight beta feedback form
that collects no sensitive data; the label and triage rules are in
[`.github/labels.md`](.github/labels.md). Do not include credentials, real recipient addresses,
message content, provider payloads, browser storage contents, or personal data in issues, fixtures,
logs, or pull requests.

External pull requests are **not accepted for now**. If you would like to suggest a change, open an
issue describing the problem or the change you would like to see; see
[`CONTRIBUTING.md`](CONTRIBUTING.md) for details, local development commands, and fork/branding
terms.

Do not report security vulnerabilities in a public issue. Follow [`SECURITY.md`](SECURITY.md),
which describes the preferred private reporting channel and the coordinated-disclosure process. The
repository owner must verify that GitHub private vulnerability reporting is enabled before the
project relies on it; creating the policy file does not enable the channel.

Project branding is separate from the source-code license. See [`TRADEMARK.md`](TRADEMARK.md) before
reusing the Mail-Chemistry name, logo, or visual identity.

## License

Mail-Chemistry is licensed under the **GNU Affero General Public License v3.0 or later** (SPDX:
`AGPL-3.0-or-later`). The full license text is in [`LICENSE`](LICENSE).

You may use, copy, modify, and redistribute this project under that license. Two provisions are
worth knowing before you build on it:

- **Network use (AGPL §13).** If you run a modified version of Mail-Chemistry as a network service,
  you must offer its users the corresponding source code. The unmodified project already links to its
  own source from the application footer; a modified deployment must do the same for its own code.
- **No warranty (AGPL §15).** The software is provided as-is, without warranty of any kind.

The application footer displays the Appropriate Legal Notices required by AGPL §5(d): copyright,
absence of warranty, the right to convey the work, a link to the license, and a link to the source.

Third-party dependencies keep their own licenses and are not relicensed by this choice. The
dependency inventory and the visual-asset inventory are in
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md), with the complete generated package list in
[`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md). The project name, logo, and visual identity
are governed separately by [`TRADEMARK.md`](TRADEMARK.md).

## Relationship to ESIray

Mail-Chemistry is an independent project. ESIray is a separate project that served only as a
read-only technical reference for a compatible Next.js toolchain baseline and conventions.
Mail-Chemistry has no runtime or build dependency on ESIray's source tree, deployment state,
database, credentials, or services, and does not modify ESIray. A future ESIray integration may be
designed, but it is not part of the current simulator and will require a separate product and
security review.
