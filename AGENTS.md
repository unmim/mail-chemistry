# Mail-Chemistry — AGENTS.md

> Agent and contributor instructions for Mail-Chemistry.
> Read this file and `README.md` before making a meaningful change.
> For contribution or dependency work, also read `CONTRIBUTING.md` and `THIRD_PARTY_NOTICES.md`;
> for a suspected vulnerability, follow `SECURITY.md` instead of opening a public issue.

## Project overview

Mail-Chemistry is an independent, local-first email failover playground. It helps users understand
provider priority, failover decisions, definitive failures, and ambiguous delivery outcomes through
reproducible simulations.

The initial product is simulation-only. It has no accounts, database, billing, real email sending,
provider API calls, AI backend, or credential storage.

Mail-Chemistry is licensed under the GNU Affero General Public License v3.0 or later
(`AGPL-3.0-or-later`). The license text is in `LICENSE`.

### AGPL obligations that constrain code changes

- **Every source file carries an SPDX header.** Start each new or modified source file with the
  `SPDX-License-Identifier: AGPL-3.0-or-later` notice and a copyright line. AGPL §5(a)–(b) require
  prominent notices that the work is released under this License. `pnpm run check:license` enforces
  this mechanically and runs in CI.
- **The interactive UI must keep its Appropriate Legal Notices.** AGPL §5(d) requires the interface
  to display the copyright notice, the absence of warranty, the right to convey the work, and how to
  view the License. `src/lib/licensing/agpl.ts` owns that content and `src/app/page.tsx` renders it.
  Do not remove or weaken the legal-notice section or the footer source link.
- **The footer source link must stay.** AGPL §13 requires a modified version operated over a network
  to offer its users the corresponding source. The unmodified project satisfies this by linking to
  its own repository; any fork or self-hosted deployment must do the same for its own code.
- **Do not add incompatible additional terms.** AGPL §7 permits additional terms but forbids further
  restrictions on the granted rights. Never add a license, EULA, or usage restriction to this project
  that would narrow AGPL rights for downstream users.
- **Do not remove or alter `LICENSE`.** The file must remain a verbatim copy of the official FSF text.

### Contribution, trademark, and asset rules

- **Inbound contributions are outbound.** Accepted contributions are licensed under
  `AGPL-3.0-or-later`; there is no CLA and no DCO sign-off. See `CONTRIBUTING.md` for the full terms.
  Do not add a CLA, a DCO requirement, or a contributor agreement without an explicit owner decision.
  External pull requests are not accepted for now; direct people to open an issue, and keep
  `CONTRIBUTING.md` aligned with that policy and the real project commands.
- **Project branding is separate from the source code.** The AGPL license does not grant trademark
  rights. The name, logo, and visual identity follow `TRADEMARK.md`: forks may identify the upstream
  project and describe the relationship, but must not imply official status or endorsement, and no
  blanket branding permission is granted to modified or competing distributions.
- **Third-party assets must be compatible and recorded.** Any new dependency, font, icon, image, or
  other asset must have a license compatible with `AGPL-3.0-or-later`, and its source, version, and
  license must be recorded in `THIRD_PARTY_NOTICES.md` in the same change. `pnpm run notices:check`
  verifies that the generated dependency inventory still matches the installed graph.

### Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 App Router |
| Hosting | Cloudflare Pages static export via GitHub Actions; vinext still emits a Workers bundle |
| Language | TypeScript 5.8+ in strict mode |
| Package manager | pnpm 11.1.3 |
| Styling | Tailwind CSS 4 plus project CSS |
| Unit/component tests | Vitest + Testing Library + jsdom |
| Linting | ESLint 9 + eslint-config-next |
| Formatting | Prettier 3 |
| CI | GitHub Actions |

## Hard constraints

- **Never present simulation results as real provider delivery results.** Every result must visibly
  identify itself as simulated, including success labels and explanations.
- **Never implement real email delivery as an incidental part of a simulator task.** Provider
  adapters require an explicit product and security design.
- **Never store sensitive credentials in localStorage, IndexedDB, source code, logs, committed
  fixtures, cookies, URLs, or public environment variables.** The current persistence layer may
  store only validated, non-sensitive playground preferences.
- **Never expose server-side secrets in client code.** This project currently has no server secret.
- **Never collect personal data unnecessarily.** Do not add analytics, telemetry, accounts, or
  message-content persistence without an explicit requirement.
- **Never deploy, publish, commit, push, or modify remote resources** without explicit owner
  authorization. Local development and local verification are the default scope.
- **Do not add paid dependencies or services.** Keep local development and CI free.
- **Do not add a database, authentication, billing, or persistent user accounts** speculatively.
- **Do not modify ESIray.** It is a read-only technical reference and a separate future integration
  target, not a source dependency.
- **Do not use `Math.random()` for simulation behavior.** Scenarios must be deterministic or use an
  injected random source.
- **Do not automatically retry an ambiguous real send.** Without idempotency and reconciliation,
  another attempt can duplicate delivery.

## Engineering stance

Act as a senior engineer and architect. Deliver the smallest complete, conventional, secure
solution to the stated problem.

1. Inspect the relevant implementation and tests before deciding where a change belongs.
2. Use evidence from the repository, installed package versions, and official documentation rather
   than memory or assumption.
3. Keep changes focused. Avoid drive-by refactors, unrelated upgrades, speculative abstractions,
   and broad formatting churn.
4. Prefer correctness, then clarity, then performance. Do not trade away safety for convenience.
5. Surface invalid states explicitly. Never silently substitute a successful or safe-looking result.
6. Finish with a green local project and factual verification evidence.

## TypeScript and code style

The project uses maximum practical strictness:

- `strict`, `noUncheckedIndexedAccess`, `useUnknownInCatchVariables`,
  `noImplicitOverride`, `noFallthroughCasesInSwitch`, and `forceConsistentCasingInFileNames` are
  enabled.
- Never use `any`. Narrow `unknown` values explicitly.
- Type every function parameter and return value.
- Use `interface` for object shapes and `type` for unions or intersections.
- Prefer named exports, except for Next.js page/layout files and framework-required defaults.
- Use `const` unless reassignment is necessary; never use `var`.
- Keep functions under 50 lines and files under 300 lines where practical. Split by responsibility.
- Use `kebab-case.ts` for non-component modules and `PascalCase.tsx` for React components.
- Prefer small pure functions and explicit data flow over hidden mutable state.
- Avoid comments that merely restate code. Add a comment only when it explains a non-obvious safety
  decision.
- Do not use non-null assertions without a documented proof that the value cannot be absent.

## Architecture boundaries

```text
src/
├── app/                    # Next.js routes, metadata, and global presentation
├── features/playground/    # Playground orchestration and interactive controls
└── lib/
    ├── providers/          # Provider capability catalog, behavior profiles, and future adapter contracts
    ├── simulation/         # Pure domain rules, scenarios, validation, engine, randomness, events, behavior models, document formats, and challenge schema
    └── storage/            # Validated browser-local non-sensitive preferences and run history
```

- `src/lib/simulation/` must not import React, access browser globals, make network requests, or
  persist data.
- UI orchestration belongs in `src/features/playground/`. Add `src/components/` only when a real
  reusable visual primitive exists; do not create speculative empty abstractions.
- Provider adapters must not be placed inside the simulation engine. Simulation consumes an
  outcome model; a future real adapter produces that model from an external system.
- Browser storage must be accessed only through the storage abstraction and must treat restored
  values as untrusted input.
- Avoid barrel files unless they are the module's deliberate public API.

## Simulation correctness

The engine's central safety invariant is:

> Failover is allowed only after a definitive, non-delivering outcome. An ambiguous or timed-out
> acceptance stops the sequence.

Required behavior:

- Disabled providers are not attempted.
- Enabled providers are attempted in ascending priority order.
- Configuration with duplicate identities, invalid priorities, duplicate priorities, or no enabled
  providers is handled explicitly.
- A primary delivery confirmation stops immediately.
- A primary rejection before acceptance allows the next eligible provider to be attempted.
- Provider acceptance stops the sequence, because a second attempt could duplicate an accepted
  message. Acceptance is never reported as confirmed delivery.
- A delivery failure after acceptance stops the sequence, because the provider already accepted the
  message.
- Total failure is reported clearly when every enabled provider fails definitively.
- An unavailable provider is distinguishable from a provider that rejected a message.
- A timeout or ambiguous outcome stops immediately and explains the duplicate-delivery risk.
- Identical configuration, scenario version, and seed always produce identical attempts,
  explanations, and event records.

The delivery lifecycle has five states: `rejected-before-acceptance`, `provider-accepted`,
`delivery-confirmed`, `delivery-failed`, and `unknown`. `src/lib/simulation/delivery-state.ts` owns
the outcome-to-state mapping, the failover-safety predicate, and the terminal statuses. Keep that
rule in one place; do not re-derive it in the UI or in a component.

The route map and the message-flow timeline in `src/features/playground/` render the engine's
result. Rules:

- The timeline reads the engine's event list and keeps the engine's order, so it cannot show a step
  the engine did not take.
- The map names the delivery state, the failover decision, and the circuit state that the engine
  already decided. It never computes them.
- Every label that could be read as a real delivery outcome says "simulated", and every health
  state and every timeline entry states its meaning as text, never as color alone.
- A visual state is never the only carrier of an explanation.

A beginner starting point is an ordinary configuration, not a second simulation. Rules:

- A starting point bundles a scenario, a route, a seed, and the one idea the run teaches. It runs
  through the same engine and the same safety rule as a hand-built configuration.
- Loading a starting point replaces the route, the scenario, the seed, and the policies, so the run
  it produces is exactly the run the starting point describes.
- A starting point may not change an executable rule of the engine, and it may not present a
  simulated result as a real provider delivery.

A provider behavior profile is editable data, never a new rule. `src/lib/simulation/behavior-profile.ts`
owns the bounds, the validator, the comparison, and the copy of a profile, and the engine's request
validation, the playground's profile editor, and the browser-local preference reader all enforce
exactly those limits. Rules:

- An edited profile may only change how a simulated provider behaves. It may never change an
  executable rule of the engine, and the failover safety rule stays exactly as it was.
- The editor writes the domain's own profile shape. Never introduce a second, UI-only profile
  format that the engine has to translate.
- An unusable value is an explicit error. Never substitute a default or silently clamp an edited
  profile, and never let an invalid profile reach the engine.
- A scenario that pins every outcome keeps pinning every outcome. The interface says so plainly, so
  an edited profile never looks more powerful than it is.
- A stored profile is untrusted input: read it through bounded readers, drop an unusable profile
  instead of the whole preference record, and never store recipient data, message content, or a
  credential.

Randomness is injected, never ambient. `src/lib/simulation/random.ts` owns the seeded source, the
supported seed range, and the weighted selection; `Math.random()` is never used. A request supplies
either a seed or a random source, never both, and an invalid seed is rejected explicitly. Every run
records an ordered event list, and `src/lib/simulation/events.ts` is the single owner of those record
shapes. A result carries the engine version, the scenario version, and the seed.

Provider behavior is modeled, not hand-authored per scenario. `src/lib/simulation/behavior.ts` owns
the availability, reliability, failure mix, latency, rate-limit, and quota models, and
`src/lib/simulation/steps.ts` owns how a scenario step resolves into an outcome. Rules:

- Every model must resolve to an existing lifecycle state. Never invent an outcome that is not in
  the delivery-state map.
- An ambiguous acceptance still stops the route, whatever produced it.
- The failure mix may not contain a confirmed delivery or an unreachable provider; availability and
  reliability already model those.
- An invalid behavior profile is an explicit configuration error, never a silent substitute.
- The rate-limit window and the quota only become observable inside a route once a provider can be
  attempted more than once.

Retries are policy, not a loop. `src/lib/simulation/retry.ts` owns the retry limit, the backoff, the
jitter, and the idempotency rule. Rules:

- A retry repeats the same provider. It never bypasses the failover rule: the route only moves to
  another provider after a definitive, non-delivering outcome.
- The only exception to the stop-on-ambiguity rule is an idempotency-protected retry. It requires a
  provider that declares the `idempotency` capability and a policy that opts in, it repeats the same
  provider rather than failing over, and it stays off by default.
- Never assume a provider supports idempotency. The capability is declared by the fictional
  provider, and a provider without it must stop the route on an ambiguous result.
- The jitter is drawn from the injected random source so the delay stays part of the reproducible
  record.

The circuit breaker is a routing aid, never a safety rule. `src/lib/simulation/circuit-breaker.ts`
owns its states, transitions, the cool-down, and the recovery probe. Rules:

- The breaker only reacts to definitive failures. An ambiguous outcome stays neutral for the breaker
  and still stops the route, so an open circuit can never turn an unknown result into a failover.
- The breaker never skips a provider the route still needs: it only stops further attempts on a
  provider that has already failed definitively.
- A recovery probe is the only attempt an open circuit allows. It happens after the cool-down
  elapsed on the simulated clock, and a failed or ambiguous probe reopens the circuit.
- Every transition is recorded in the event list, so the reason a provider was skipped stays
  visible.
- The breaker advances with the simulated clock and never draws from the random source, so its
  transitions stay deterministic.

Serialized scenarios, serialized run records, and serialized challenges are data, never executable
content. `src/lib/simulation/document.ts` owns the shared envelope and the bounded field readers;
`src/lib/simulation/scenario-format.ts`, `src/lib/simulation/result-format.ts`, and
`src/lib/simulation/challenge-format.ts` own the three document formats. Rules:

- Every document names its format and its format version. The version travels with the data, so an
  old file is never silently reinterpreted as a new one.
- A parsed document is untrusted input. Every field is read through a bounded, typed reader, and a
  malformed, oversized, or unsupported document produces an explicit `SimulationDocumentError`
  rather than a substituted default.
- The serialization is canonical: the same input always produces the same fields in the same order.
  Write a document through the strict reader instead of copying a caller-supplied object.
- A document may never change an executable simulation rule. A scenario can only select an existing
  outcome, a run record only describes what already happened, and a challenge only describes and
  scores what the engine already recorded.
- A document never carries a credential, a secret, personal data, or recipient data.
- `docs/scenario-authoring.md` is the authoring guide for scenario files and Incident Room
  challenges, and `docs/document-formats.md` is the canonical schema reference; the checked-in fixtures under
  `tests/fixtures/documents/` pin the scenario and result documents. `mail-chemistry.result` is the
  single canonical run summary; do not add a second overlapping summary format.
- A document may not repeat an object key or nest more than 64 levels; `document.ts` rejects both
  explicitly before any field is read. The browser-storage threat model and malicious-import test
  plan live in `docs/browser-storage-threat-model.md`; a new stored record or import feature must
  update that model and add its fixtures.

Scenario export and import are a data boundary, never a new rule.
`src/lib/simulation/scenario-file.ts` owns the canonical file text, the safe filename, and the parse
entry point; `src/features/playground/ScenarioFiles.tsx` owns the controls. Rules:

- Export only the canonical `mail-chemistry.scenario` text; never include a recipient, a message body,
  a credential, or an engine rule.
- Check the file byte size before reading it, parse through the strict scenario reader, and show the
  explicit `SimulationDocumentError` without changing any state when the file is refused.
- An imported scenario lives only in component memory: never write it to preferences or run history,
  refuse to keep a run of one, and drop it on reset, clear local data, a preset, a challenge start,
  or choosing another scenario.
- Disclose in the interface before the file control that a scenario file stays in the browser, is
  read as simulated data, and never contacts a server or provider.

A named run is a record of what already happened, never a new rule. `src/lib/simulation/run-history.ts`
owns the kept run, its configuration, and the replay request; `src/lib/simulation/run-history-format.ts`
owns the versioned history document; `src/lib/storage/run-history.ts` owns the browser-local record.
Rules:

- A kept run may never change an executable rule of the engine. It stores the configuration the run
  used and the result the engine produced, and nothing else.
- A comparison reads the two recorded results. It never re-derives a decision, a delivery state, or
  a failover choice; the UI can only report what the engine already decided.
- A replay runs the kept configuration again with the kept seed, and the interface states plainly
  whether the engine reproduced the same outcome. The replay restores the route, the scenario, the
  seed, and the policies, so the screen shows the configuration the kept run describes.
- A kept run's identifier is derived deterministically from its name and its configuration. It never
  depends on `Math.random()`, a timestamp, or any other ambient value.
- The stored history is untrusted input. It is read through the versioned document format, and a
  record that cannot be read is reported rather than silently replaced.
- A kept run never carries a recipient, a message, a credential, or any other sensitive value. The
  history is cleared together with the other local data.
- The run-history panel discloses that kept runs live only in this browser's same-origin local
  storage, offers removal of one run and a clear-all control, and states plainly what a kept run
  never holds.

A challenge is data about a run, never a new rule. `src/lib/simulation/challenge.ts` owns the
schema, `src/lib/simulation/challenge-rules.ts` owns the authoring rules,
`src/lib/simulation/challenge-outcome.ts` owns the comparison with a recorded run, and
`src/lib/simulation/challenge-run.ts` owns the replayable run and its replay identifier. Rules:

- A challenge may never change an executable rule of the engine. It describes a scenario, a route, a
  seed, the learning material, and the outcomes that count; the engine still decides what happens.
- An outcome records the delivery state of every attempt. The authoring rules use the engine's own
  `isFailoverSafe` predicate, so a challenge can never score a run that continued the route after an
  acceptance or an ambiguous result, and the last attempt's state must produce the status the
  outcome names.
- A scoring rule reads the engine's own result. It never re-derives a decision, a delivery state, or
  a failover choice, so a challenge can only score what the engine already recorded.
- A score rewards the expected outcome more than an acceptable one, and a challenge with no score
  awards no points. A challenge must never reward blind retries, duplicate sends, or treating an
  unknown outcome as a definitive failure.
- A challenge's policies use the engine's own limits, through `src/lib/simulation/policy-validation.ts`.
  A challenge does not get its own rules.
- A challenge's replay identifier is derived deterministically from its configuration. It never
  depends on `Math.random()`, a timestamp, or any other ambient value.
- The authoring rules are mechanical, not advisory: they report every problem at once, and a
  challenge that breaks them is an explicit error rather than something a learner discovers.
- A challenge never carries a recipient, a message, a credential, or any other sensitive value.

An authored challenge is data that the interface loads into the Free Lab, never a second simulation.
`src/lib/simulation/challenges.ts` owns the authored catalog and validates every entry against the
authoring rules, `src/lib/simulation/challenge-profiles.ts` owns the behavior profiles the authored
challenges pin, `src/lib/simulation/challenge-apply.ts` owns the route a challenge starts with,
`src/features/playground/challenge-policies.ts` owns the mapping from a challenge's policies to the
playground's controls, `src/features/playground/IncidentRoom.tsx` owns the panel, and
`src/features/playground/useIncidentChallenge.ts` owns the active challenge and the score of the
last run. Rules:

- Starting a challenge replaces the route, the scenario, the seed, and the policies, so the run it
  produces is exactly the run the challenge describes.
- A provider the challenge does not name is switched off, and a provider whose profile the challenge
  does not pin goes back to the catalog's own profile, so an edited profile from an earlier
  experiment can never change a challenge's run.
- A challenge's pinned retry and circuit-breaker policies are applied to the controls, not just to
  the replay request. A challenge that pins no policy gets the default policies.
- A control a challenge does not allow is not offered. The interface never renders a control the
  challenge has taken away, and the scenario the challenge names stays fixed while it runs.
- A challenge that allows an advanced control reveals the advanced mode, so the interface never
  offers a control the learner cannot reach.
- The score reads the engine's own result through the challenge comparison. The panel never
  re-derives a decision, a delivery state, or a failover choice.
- A challenge pins the provider behavior profiles it needs, so its run is deterministic whatever seed
  the learner picks.
- The authored outcomes must cover every safe run the allowed controls can reach. A learner must
  never earn no points for a run the challenge could reasonably have scored. The coverage is checked
  mechanically by `tests/unit/simulation/challenge-coverage.test.ts`, which enumerates the route
  orders, the enablement subsets, and the retry settings the allowed controls permit and runs the
  engine on each one. A challenge may therefore only allow a control that suite enumerates; the
  seed, the circuit breaker, and an edited provider profile would need the enumeration extended
  first.
- An ambiguous result is a stop, not a failure. A challenge may describe a run that stops on an
  unknown outcome, but it may never score a continuation after one — not even an
  idempotency-protected retry — because that would reward a duplicate-delivery risk. A challenge
  that would need such an outcome must not offer the control that produces it.
- A score may only reward a run that did not lose the message. A confirmed delivery, an honest
  acceptance, and a safe stop on an unknown result may earn points; a rejection, a delivery failure
  after acceptance, and a route with no eligible provider may not. The lost-status predicate lives
  in `src/lib/simulation/delivery-state.ts`, beside the terminal-status mapping it reads.
- The authored catalog is the single owner of the authored content, so the interface can never show
  two different versions of the same challenge.

A challenge completion is a record of what already happened, never a new rule.
`src/lib/simulation/challenge-progress.ts` owns the record and its states,
`src/lib/simulation/challenge-progress-format.ts` owns the versioned document, and
`src/lib/storage/challenge-progress.ts` owns the browser-local record. Rules:

- A completion is recorded when a run reaches the challenge's expected outcome. It names the
  challenge, the version of its content, the replay key of its configuration, and the points the run
  earned.
- The replay key is what makes a completion replayable. A completion recorded against a challenge
  whose configuration changed is reported as outdated, never counted as done.
- The progression never changes a challenge, a run, or an executable rule of the engine. It describes
  what the engine already decided.
- The record holds no recipient, no message, and no credential, and it is cleared together with the
  other local data.

A glossary entry is static reference text about the simulation's own concepts, never a new rule.
`src/features/playground/glossary.ts` owns the entries and `src/features/playground/GlossaryTerm.tsx`
owns the inline disclosure. Rules:

- A glossary entry may never change an executable rule of the engine, and it must never describe a
  real provider's behavior as if it were the rule the simulator applies.
- Every entry states what the term means in general and what the term means inside this playground.
  The second part is not optional: it is what keeps the definition honest about what is simulated.
- The glossary module is the single owner of the entries, so the interface can never show two
  different definitions for the same term.
- A term is a native control with an accessible name and a visible expanded state. It never relies on
  hover, pointer, or color alone.
- A glossary link may only be placed where the interface actually uses that term. Never add a term
  to a sentence it does not belong to.

An understand concept is static reference text about a reliability idea, never a new rule.
`src/features/playground/understand.ts` owns the concepts,
`src/features/playground/UnderstandPanel.tsx` owns the panel, and
`src/features/playground/UnderstandLink.tsx` owns the contextual link. Rules:

- An understand concept may never change an executable rule of the engine, a challenge, or a run, and
  it must never describe a real provider's behavior as if it were the rule the simulator applies.
- Every concept states what the idea is, what it means in real email delivery, and what it means
  inside this playground. The real-practice part and the simulated part are always separate: that
  separation is what keeps the explanation honest about what is simulated.
- A contextual link may only be placed where the interface actually uses that concept. Never link a
  concept from a place that does not show it.
- The deeper text is progressively disclosed, and a link opens the concept it names and moves the
  focus to it, so a keyboard or screen-reader user lands on the explanation.
- The layer is reference material: it is never required to finish a challenge, and it adds no
  dependency, no network request, no account, and no backend.

A diagram is reference material that draws a mechanic the learner would otherwise have to imagine,
never a new rule. `src/features/playground/diagrams.ts` owns the diagram content and
`src/features/playground/Diagram.tsx` draws it. Rules:

- A diagram may never change an executable rule of the engine, a challenge, or a run, and it must
  never describe a real provider's behavior as if it were the rule the simulator applies.
- A diagram is drawn with semantic HTML, not an image. The steps are an ordered list, the ways out
  of a step are a nested list, the role of a step is written as text, and every way out says its
  condition and its outcome in words. No part of a diagram may depend on color alone.
- A diagram names the delivery states with the interface's own labels from
  `src/features/playground/run-labels.ts`, so it cannot drift away from the words the result panel
  uses.
- A diagram belongs to the concept that teaches it, and it stays inside that concept's disclosure,
  so the deeper text remains progressively disclosed.

A reference is a source a learner can check, never a rule. `src/features/playground/references.ts`
owns the references. Rules:

- A reference may never change an executable rule of the engine, a challenge, or a run, and it must
  never be presented as the simulator's own rule. Every reference says what it supports, and the
  wording never claims a source describes what the simulator applies.
- A reference is a published standard, an engineering guide, or a provider's own documentation. A
  draft that has not been published is not a reference.
- Every address is opened before it is added, and the day it was checked is recorded next to it. A
  broken or moved address is removed or replaced, never left in place.
- The references are local text with a link. The interface never fetches anything at runtime, and
  the layer adds no dependency, no network request, no account, and no backend.

An educator guide is static reference material for a class, never a new rule.
`src/features/playground/educator.ts` owns the discussion prompts, and
`src/features/playground/scenario-reference.ts` derives the reproducible scenario references from the
challenge and provider catalogs; `src/features/playground/EducatorPanel.tsx` renders both. Rules:

- A guide may never change an executable rule of the engine, a challenge, a run, or a stored record,
  and it must never describe a real provider's behavior as if it were the rule the simulator
  applies.
- Every authored challenge has a guide, every prompt is phrased as a question with what to listen
  for, and `validateEducatorGuides()` reports every problem at once so a broken guide is an explicit
  error.
- A reproducible scenario reference is derived from the challenge and provider catalogs, never
  copied by hand: the scenario, seed, route, policies, controls, expected outcome, and deterministic
  replay key all follow the challenge it names.
- The expected outcome and delivery states use the interface's own simulated labels from
  `run-labels.ts`, so no reference can present a simulated result as a real delivery.
- Guides are progressively disclosed and stay out of the beginner path; the panel adds no dependency,
  no runtime network request, no account, and no backend, and it carries no recipient, message, or
  credential.

When extending scenarios, add focused tests for the success and safety paths. Do not weaken an
assertion merely to make a new scenario pass.

## Mutation Testing and Test Adequacy

Mutation testing with StrykerJS is a permanent engineering practice, not a one-off experiment.
`stryker.config.json` owns the configured scope, runner, reporters, and exclusions.
`pnpm run test:mutation` runs the focused configured baseline; mutation testing is intentionally
separate from the normal test suite and is not a mandatory CI gate yet. Reports are written under
`reports/mutation/` and are ignored by Git.

- **Mandatory autonomous assessment.** Every autonomous coding session must decide whether its
  change needs mutation testing and act on that decision. When a change touches a simulation rule,
  safety rule, validator, parser, scoring comparison, seeded randomness, document format, or any
  configured mutation target, run a focused mutation command for the changed module first, inspect
  the result, strengthen behavior tests where a real gap exists, and rerun. For behavior-neutral
  work or when a run is not practical, state that explicitly with the reason instead of silently
  skipping the assessment. A final report must include the exact mutation command and its actual
  result, or the exact reason it was not run.
- **High-priority targets.** Delivery state and failover safety, retry and idempotency rules, the
  circuit breaker, policy validation, seeded randomness, scenario and behavior resolution, document
  readers and serializers, challenge scoring and outcome comparison, and the engine's failover
  decision paths.
- **Low-priority targets.** Presentation-only text and markup, static glossaries, diagrams and
  educator copy, generated inventories, documentation punctuation, and defensive branches already
  proven unreachable. Do not mutate these by default; add one only when a specific behavior needs
  proof.
- **Required workflow.** Start from the configured scope and focused unit test files. Prefer a
  targeted run such as
  `pnpm exec stryker run --mutate src/lib/simulation/random.ts --testFiles tests/unit/simulation/random.test.ts`
  for a focused change, and broaden to the configured scope or wider globs when the change crosses
  modules. Inspect every survivor, no-coverage mutant, timeout, and ignored mutant. Add or improve
  behavior tests for real gaps, classify equivalent or unreachable mutants with concrete evidence,
  rerun the targeted tests and mutation command, then run the applicable full quality gates. Never
  add trivial assertions, weaken a rule or threshold, or ignore mutants merely to inflate a score.
  Do not introduce an arbitrary global score threshold; record actual counts and classifications.
- **Quality standards.** A mutant is killed only by a behavioral assertion about observable output
  or a promised error contract, never by a meaningless assertion or implementation-detail snapshot.
  Tests must remain deterministic and must not use wall-clock time, real providers, credentials, or
  network access. When a mutation exposes a real safety or behavior gap, fix the test or the code;
  do not hide it. A timeout counts as detected only after its cause is understood and recorded.
- **Transparent exceptions.** `ignoreStatic: true` is currently configured because the installed
  `@stryker-mutator/vitest-runner@10.2.0` with Vitest 4.1.11 does not reliably reload module-level
  state for static mutants (mutations in top-level lookup tables were observed to survive despite
  direct assertions on their values). The ignored count is reported alongside scored mutants, and
  those values remain covered by ordinary unit assertions. Any further exclusion or ignored mutant
  needs a concrete reason in the change and final report. Never commit `reports/` or
  `.stryker-tmp/`.

## Testing and quality gates

Tests are behavioral and deterministic. No test may contact a real provider, require credentials,
or depend on wall-clock timing.

- Unit tests live in `tests/unit/` and mirror the relevant `src/` boundary.
- Integration/component tests live in `tests/integration/` and cover interactions between UI and
  pure modules.
- End-to-end tests belong in `tests/e2e/` only when Playwright setup is justified by a critical
  user journey.
- Use `describe`/`it` or `describe`/`test`, arrange-act-assert, and one behavior per test.
- Mock only system boundaries. Assert public behavior and result shape, not private implementation.
- Every changed business rule needs success and important failure-path coverage.
- Maintain meaningful coverage; never add trivial assertions or ignore directives to inflate it.

Run targeted tests first, then the applicable full gates:

```bash
pnpm run format:check
pnpm run check:license
pnpm run lint
pnpm run check
pnpm run test:unit
pnpm run test:integration
pnpm run test:coverage
pnpm run build
```

Also run `pnpm run test:e2e` when an end-to-end-covered journey changes. Run a fresh install with
`pnpm install --frozen-lockfile` when dependency or lockfile behavior changes, and regenerate the
dependency inventory with `pnpm run notices:generate` in that case.

Every claim in a final report must name the exact command and its actual result. A skipped,
unrun, or failed check is not green. If a gate cannot pass, fix the introduced issue or report the
project as blocked with the exact evidence.

## Security, privacy, accessibility, and performance

### Security and privacy

- Treat browser storage, URL parameters, imported data, and localStorage values as untrusted.
- Validate and bound external input before use.
- Never log credentials or sensitive message content. This project currently needs no logging of
  simulation inputs.
- Never execute user-provided code or evaluate dynamic source.
- Use `crypto.randomUUID()` only when an unpredictable identifier is actually required; simulation
  identifiers do not require randomness.
- Future real integrations must define authentication, abuse prevention, quota, secret handling,
  CORS constraints, idempotency, and reconciliation before implementation.

### Accessibility

- Use semantic elements and native controls before ARIA.
- Every control needs an accessible name, keyboard operation, and visible focus.
- Do not communicate status by color alone.
- Preserve logical heading order and announce dynamic result changes in a useful way.
- Respect `prefers-reduced-motion` and support narrow viewports.

### Performance

- Keep the initial route small and avoid unnecessary client boundaries.
- Do not memoize without a demonstrated benefit.
- Do not load large libraries or external assets for a small interface.
- Keep simulation work proportional to the small, bounded provider list.

## Change workflow

1. Read the relevant implementation, tests, and public documentation before changing behavior.
2. Implement only the focused scope required by the change.
3. Run targeted tests, then the applicable full verification gates.
4. Record exact commands, results, and unresolved issues in the pull request or issue description.
5. Update `README.md` and the public documentation when user-visible behavior or contributor
   workflow changes. Do not mark planned capabilities as implemented.

Public planning is in `docs/mail-chemistry-plan.md`; the current build's implemented and
not-implemented features are summarized in `README.md`. Keep both factual and consistent with the
code.

The project license is AGPL-3.0-or-later and the full terms are in `LICENSE`. Do not remove
`LICENSE`, change the SPDX identifier, or narrow the granted rights.

## Git and remote operations

- Do not commit, push, create tags, publish packages, or deploy unless explicitly authorized.
- Do not rewrite or destructively manipulate Git history.
- Keep the working tree focused and review `.gitignore` after introducing generated files.
- Never commit `.env*`, `.dev.vars`, keys, credentials, local databases, Worker state, build output,
  coverage output, or test traces.
- Use conventional commit messages if a future owner authorizes commits:
  `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.

## Definition of done

A task is done only when the implementation is focused and complete, meaningful tests pass,
applicable formatting/lint/type/build gates pass, documentation matches reality, and the final
report distinguishes implemented behavior from future plans.
