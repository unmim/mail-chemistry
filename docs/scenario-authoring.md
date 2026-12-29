# Scenario and challenge authoring guide

Mail-Chemistry scenarios and Incident Room challenges are data. A scenario selects the outcome of
each simulated attempt, and a challenge adds a route, a seed, policies, and learning material around
a scenario. Neither can add or change an executable rule of the engine.

The failover safety invariant is always enforced by the engine:

> Failover is allowed only after a definitive, non-delivering outcome. An ambiguous or timed-out
> acceptance stops the sequence.

No scenario or challenge field can express an exception to that rule. A challenge's outcomes,
scores, and explanations are checked against the engine's own delivery states, so a document can
only describe and score what the engine already decided.

## Ways to author

### 1. Local scenario file

The Scenario files section of the playground exports the active scenario as a canonical
`mail-chemistry.scenario` document and imports a scenario file through the strict bounded reader.

- Start from an exported file or from the shape below, edit it, and import it.
- The file is treated as untrusted data. It may not exceed 2,000,000 bytes, duplicate an object key,
  nest deeper than 64 levels, name another format, name another format version, or contain a
  malformed or invalid scenario. A refusal shows the explicit error and changes nothing.
- An imported scenario lives only in the playground's component memory. It is not written to
  preferences, kept runs, or local storage, and keeping a run of one is refused because the kept-run
  format stores only a scenario id.
- Reset, clear local data, loading a starting point, starting a challenge, or choosing another
  scenario drops the imported scenario. Import is unavailable while a challenge is active.
- Unknown fields are ignored on read and dropped on export. The writer is canonical: the same
  scenario always produces the same fields in the same order.

Export is for local use and for sharing a file directly. The project does not host a community
scenario catalog, moderation queue, or sharing service; imported files are not official
Mail-Chemistry scenarios.

### 2. Repository scenario or challenge

An official scenario lives in `SIMULATION_SCENARIOS` in `src/lib/simulation/scenarios.ts`. An
official Incident Room challenge lives in `INCIDENT_CHALLENGES` in
`src/lib/simulation/challenges.ts`. Changes to either must include tests and pass the full quality
gates described at the end of this guide.

## Scenario document (`mail-chemistry.scenario`)

A scenario document is a JSON object with the common envelope from
[`docs/document-formats.md`](document-formats.md):

```json
{
  "format": "mail-chemistry.scenario",
  "formatVersion": "1.0.0",
  "scenario": {
    "id": "my-fallback",
    "name": "First provider rejects, second confirms delivery",
    "description": "A definitive rejection before acceptance makes it safe to attempt the next provider.",
    "version": "1.0.0",
    "outcomes": [
      {
        "outcome": "rejected",
        "failureCategory": "network",
        "message": "Simulated network failure before acceptance."
      },
      {
        "outcome": "delivered",
        "failureCategory": "none",
        "message": "Simulated delivery was confirmed."
      }
    ]
  }
}
```

### Scenario fields

| Field | Rule |
|---|---|
| `id` | String, 1-100 characters, not blank. Keep it stable and unique; it identifies the scenario in results, preferences, and kept runs. |
| `name` | String, 1-200 characters. Shown in the interface; the interface appends "(imported)" for an imported scenario. |
| `description` | String, 1-2,000 characters. |
| `version` | String, 1-50 characters, not blank. Increment it when the scenario's content changes. It travels in the result record. |
| `outcomes` | Array of 1-100 steps. Each step is either a pinned outcome or a behavior step, in the order the enabled providers are tried. |

### Pinned outcome steps

```json
{
  "outcome": "rejected",
  "failureCategory": "network",
  "message": "Simulated network failure before acceptance.",
  "weight": 1,
  "alternatives": [
    {
      "outcome": "timeout",
      "failureCategory": "timeout",
      "message": "Simulated timeout before acceptance.",
      "weight": 2
    }
  ]
}
```

- `outcome` is one of the attempt outcomes in the table below.
- `failureCategory` must be compatible with that outcome.
- `message` is bounded simulation explanation text, up to 2,000 characters. It is not a real
  message body. Write it in the simulated voice, for example "Simulated delivery was confirmed."
- `weight` is optional and must be positive. It defaults to 1 and only matters when the step has
  `alternatives`.
- `alternatives` is optional, up to 20 entries. Each alternative needs its own `outcome`,
  compatible `failureCategory`, `message`, and a positive `weight`.

A step without `alternatives` always produces the same outcome, whatever the seed is. A step with
`alternatives` draws from the seeded random source using the relative weights, so the same seed
always produces the same choice and a different seed may produce a different one. `Math.random()`
is never used.

| `outcome` | Allowed `failureCategory` values | Delivery state |
|---|---|---|
| `rejected` | `network`, `rate-limit`, `provider-error`, `quota-exhausted` | `rejected-before-acceptance` |
| `unavailable` | `unavailable` | `rejected-before-acceptance` |
| `accepted` | `none`, `accepted-unconfirmed` | `provider-accepted` |
| `delivered` | `none` | `delivery-confirmed` |
| `delivery-failed` | `delivery-failure` | `delivery-failed` |
| `timeout` | `timeout` | `unknown` |
| `ambiguous` | `unknown` | `unknown` |

Only `rejected-before-acceptance` is failover-safe. Acceptance, confirmed delivery, delivery
failure after acceptance, and an unknown result all stop the route, because another attempt could
duplicate an accepted message. A step may describe any of these outcomes; it cannot make the engine
continue after them.

### How steps map to providers

Outcome steps are positional, not keyed by provider id. Step 1 resolves the first eligible provider
in ascending priority order among enabled providers, step 2 resolves the second, and so on. Retries
of the same provider re-resolve that provider's own step, so a step with alternatives or a behavior
step may resolve differently on each attempt. The scenario must have at least as many steps as the
enabled providers of the route; validation rejects a run with more enabled providers than steps.
Extra trailing steps are allowed.

### Behavior steps

```json
{ "resolve": "provider-behavior" }
```

A behavior step resolves the attempt from the provider's behavior profile instead of a pinned
outcome. The provider must have a behavior profile at run time; the fictional catalog providers do.
The profile is editable data, never a rule of the engine. Its limits are owned by
`src/lib/simulation/behavior-profile.ts`:

| Profile field | Rule |
|---|---|
| `availability` | Number from 0 to 1. How often the provider is reachable. |
| `reliability` | Number from 0 to 1. How often a reachable attempt confirms delivery. |
| `errorMix` | Non-empty list of `{ category, weight }`. `category` is one of `network`, `rate-limit`, `provider-error`, `quota-exhausted`, `delivery-failure`, `accepted-unconfirmed`, `timeout`, `unknown`; `weight` is positive. `none` and `unavailable` are not allowed: reliability models confirmed delivery and availability models reachability. |
| `latency` | `{ minMs, maxMs }`, whole milliseconds, `0 <= minMs <= maxMs <= 3,600,000`. |
| `rateLimit` | Optional `{ limit, windowMs }`: integer `limit >= 0`, whole milliseconds `windowMs` from 1 to 3,600,000. |
| `quota` | Optional `{ limit }`: integer `limit >= 0`. |

The engine resolves a behavior attempt in a fixed order: quota and rate limit first, then
reachability, then acceptance from reliability, then the failure mix for an unsuccessful reachable
attempt. Every resolved outcome is one of the eight attempt outcomes above and maps to the same
delivery states, so a behavior step cannot produce an outcome outside the lifecycle.

### Determinism and versioning

A run's seed is an integer from 0 to 4,294,967,295. Identical configuration, scenario version, and
seed always produce the same attempts, explanations, and event records. The result carries the
scenario id, the scenario version, the engine version, and the seed.

- A content change to a scenario increments `scenario.version`.
- A change to the shape or rules of a document format increments its `formatVersion` in the owning
  module, the fixture, and `docs/document-formats.md`.
- A change to the engine's observable behavior increments `SIMULATION_ENGINE_VERSION`.

### What a scenario must never contain

- A real recipient, message body, provider payload, credential, API key, secret, or other personal
  data. The `message` field is simulated explanation text only.
- Executable code, templates, HTML, or a URL that the interface might load or render. Scenario text
  is rendered as text and never evaluated.
- A claim that a simulated result is a real provider delivery, or that an acceptance is a confirmed
  delivery. Every result in the interface is labeled as simulated.

## Official scenario catalog

Add or edit scenarios in `src/lib/simulation/scenarios.ts` using the `SimulationScenario` type. The
canonical document tests (`tests/unit/simulation/canonical-schemas.test.ts` and
`tests/unit/simulation/scenario-file.test.ts`) round-trip every catalog scenario through the strict
reader, and the engine validation tests cover configuration errors, determinism, and the safety
invariant.

When adding an official scenario:

1. Keep the `id` unique and stable, and write `message` text that says it is simulated.
2. Cover the new success and safety paths with focused deterministic tests: the expected outcome,
   the failover decision, any ambiguous stop, and an important failure path. Do not weaken an
   existing assertion to make a new scenario pass.
3. Update `scenario.version` when changing existing content, and update `docs/document-formats.md`
   if a document shape changes.
4. Run the quality gates below. A scenario definition needs focused tests covering its fixture
   round-trip, determinism, state transitions, and explanation evidence.

Pinned scenarios stay honest when every outcome is fixed: the interface notes that an edited
provider profile cannot change a scenario that pins every outcome.

## Incident Room challenge authoring

An Incident Room challenge is authored data in `src/lib/simulation/challenge.ts`, validated by the
mechanical authoring rules in `src/lib/simulation/challenge-rules.ts` and serialized as
`mail-chemistry.challenge` in `docs/document-formats.md`. The authored catalog lives in
`src/lib/simulation/challenges.ts`, and the behavior profiles a challenge pins live in
`src/lib/simulation/challenge-profiles.ts`. Starting a challenge replaces the route, scenario, seed,
and policies, so the run it produces is exactly the run it describes.

### Challenge shape

| Field | Rule |
|---|---|
| `id`, `version`, `title`, `learningObjective`, `premise`, `tradeOff` | Non-empty text. Increment `version` when the content changes; the replay key includes it. |
| `scenarioId` | Must name an existing catalog scenario; a challenge cannot define its own scenario. |
| `seed` | Integer from 0 to 4,294,967,295. |
| `route` | At least one entry; the format allows up to 20. Each entry names a catalog provider id, a boolean `enabled`, an integer `priority >= 1`, and an optional valid behavior profile. Provider ids must be unique and priorities must be unique. A provider the challenge does not name is switched off. A provider whose profile the challenge does not pin uses the catalog's own profile. |
| `availableControls` | Any of `provider-order`, `provider-enablement`, `seed`, `retry-policy`, `circuit-breaker`, `provider-profile`. A control not named is not offered. |
| `simulationRules` | At least one non-empty rule string. Describe the engine rule the learner needs; do not add a new rule. |
| `expectedOutcome`, `acceptableOutcomes` | Outcomes that describe finished runs. See the rules below. The format allows up to 10 acceptable outcomes. |
| `score` | Optional `{ expectedPoints, acceptablePoints }`. If present, `expectedPoints` is an integer `> 0`, `acceptablePoints` is an integer `>= 0`, and `expectedPoints > acceptablePoints`. A challenge with no score awards no points. |
| `hints` | Optional, up to 10 `{ title, body }` entries with non-empty text. |
| `retryPolicy`, `circuitBreakerPolicy` | Optional policies using the engine's own limits (below). |

### Outcome rules

An outcome records the terminal status, the attempted providers in order, the delivery state each
attempt reached, the final provider when the route reached one, and a non-empty explanation.

`validateChallenge` checks all of these rules and reports every problem at once:

- `attemptedProviderIds` and `finalProviderId` must name providers in the challenge's route.
- `attemptStates` must have the same length as `attemptedProviderIds`.
- Every attempt except the last must be failover-safe, which means its delivery state is
  `rejected-before-acceptance`. A continuation after `provider-accepted`, `delivery-confirmed`,
  `delivery-failed`, or `unknown` is rejected.
- The last attempt's delivery state must produce the named `status`:
  - `rejected-before-acceptance` produces `simulated-failure`,
  - `provider-accepted` produces `simulated-provider-accepted`,
  - `delivery-confirmed` produces `simulated-delivery-confirmed`,
  - `delivery-failed` produces `simulated-delivery-failed`,
  - `unknown` produces `simulated-ambiguous`.
- No two outcomes may describe the same run.
- An outcome with `simulated-provider-accepted` must not use the word "confirm" in its explanation,
  because acceptance is not confirmed delivery.
- An outcome with `simulated-ambiguous` must say that the route stopped or that the duplicate risk,
  unknown result, or unconfirmed acceptance remains. Its explanation must match one of `stop`,
  `risk`, `duplicate`, `unknown`, or `not confirm`.

A challenge may describe a run that stops on an unknown outcome, but it may never score a
continuation after one, not even an idempotency-protected retry.

### Score rules

- A score may only reward a run that did not lose the message. The lost statuses are
  `simulated-failure`, `simulated-delivery-failed`, and `no-eligible-providers`. A challenge with a
  score cannot name a lost status in an outcome it scores.
- The score reads the engine's own recorded result through the challenge comparison; it never
  re-derives a decision, a delivery state, or a failover choice.
- The expected outcome earns more points than an acceptable outcome. A challenge with no score
  awards no points.

### Controls and coverage

The coverage suite in `tests/unit/simulation/challenge-coverage.test.ts` enumerates every run the
allowed controls can reach, runs the engine on each one, and requires:

- every safe run the allowed controls can reach to be covered by a scoring outcome;
- no run that lost the message to be scored;
- every authored outcome to be reachable by a permitted run;
- every allowed control to be one the suite enumerates.

The suite currently enumerates only `provider-order`, `provider-enablement`, and `retry-policy`. A
challenge may therefore only allow those controls. Allowing `seed`, `circuit-breaker`, or
`provider-profile` would change a run in ways the enumeration does not model; the enumeration must
be extended before a challenge may offer one of them.

To keep a challenge deterministic whatever seed the learner picks, pin the behavior profiles the
challenge needs in its route. The `primary-throttle` challenge also pins a circuit-breaker cool-down
longer than the retry schedule the learner can reach, so a retry cannot outlast the incident inside
one run.

### Policies

Policies use the engine's own limits through `src/lib/simulation/policy-validation.ts`:

| Policy | Limits |
|---|---|
| Retry | `maxRetries` integer 0-5; `backoffMs` and `jitterMs` whole milliseconds 0-300,000; `retryAmbiguousWithIdempotency` boolean. The idempotency-protected retry stays off by default and only applies to a provider that declares the `idempotency` capability. |
| Circuit breaker | `enabled` boolean; `failureThreshold` integer 1-10; `successThreshold` integer 1-5; `recoveryTimeoutMs` whole milliseconds 0-3,600,000. The breaker only reacts to definitive failures and never turns an unknown outcome into a failover. |

A challenge does not get policy rules of its own.

### Educator guide and reference

Every authored challenge needs an educator guide in `src/features/playground/educator.ts`. The
guide has at least two discussion prompts with unique identifiers, each phrased as a question ending
with `?` and paired with what a good answer should mention. `validateEducatorGuides()` reports every
missing or malformed guide at once. The reproducible scenario reference is derived from the challenge
and provider catalogs automatically, so it cannot drift from the challenge.

### Adding an authored challenge

1. Add or reuse a catalog scenario.
2. Add the pinned behavior profiles to `challenge-profiles.ts` if the incident needs them.
3. Add the challenge to `INCIDENT_CHALLENGES` in `challenges.ts` and keep `validateIncidentChallenges()`
   returning no issues.
4. Add its educator guide and verify `validateEducatorGuides()` returns no issues.
5. Add focused tests for its expected outcome, determinism, replay key, and failure paths, and
   confirm the coverage suite passes without weakening it.
6. Update `README.md` or the relevant documentation if user-visible behavior changes.

## Verification

Run targeted tests while authoring, then the applicable full gates with pnpm 11.1.3 from the
repository root:

```bash
corepack pnpm@11.1.3 run format:check
corepack pnpm@11.1.3 run check:license
corepack pnpm@11.1.3 run notices:check
corepack pnpm@11.1.3 run lint
corepack pnpm@11.1.3 run check
corepack pnpm@11.1.3 run test:unit
corepack pnpm@11.1.3 run test:integration
corepack pnpm@11.1.3 run test:coverage
corepack pnpm@11.1.3 run build
```

Useful focused commands:

```bash
corepack pnpm@11.1.3 exec vitest run --config vitest.config.ts tests/unit/simulation/scenario-file.test.ts
corepack pnpm@11.1.3 exec vitest run --config vitest.config.ts tests/unit/simulation/scenario-format.test.ts
corepack pnpm@11.1.3 exec vitest run --config vitest.config.ts tests/unit/simulation/challenges.test.ts
corepack pnpm@11.1.3 exec vitest run --config vitest.config.ts tests/unit/simulation/challenge-coverage.test.ts
corepack pnpm@11.1.3 exec vitest run --config vitest.config.ts tests/unit/playground/educator.test.ts
```

A documentation-only contribution still runs `format:check` and `check:license` and states exactly
what was run and what was not.

## Licensing and contribution terms

Mail-Chemistry is licensed under AGPL-3.0-or-later and accepts contributions under inbound =
outbound terms, with no CLA and no DCO sign-off. External pull requests are not accepted for now;
propose a scenario or challenge change through an issue. See [`CONTRIBUTING.md`](../CONTRIBUTING.md).

- A scenario file you export is your own data. A scenario or challenge file you contribute to the
  repository is a contribution under the same terms: you license it under AGPL-3.0-or-later and
  confirm you authored it or have the right to share it.
- The document formats stay data-only and carry no license field. Repository contribution terms
  govern contributed files.
- Do not include third-party text, real recipients, message bodies, credentials, secrets, or other
  personal data in a contributed scenario, challenge, fixture, or test.
- The official catalog is the authored set the maintainers review and ship. Imported files are not
  official, and no community catalog or sharing service is hosted.

## Related documents

- [`docs/document-formats.md`](document-formats.md): canonical schemas, bounds, versions, and
  fixtures.
- [`docs/browser-storage-threat-model.md`](browser-storage-threat-model.md): stored-data inventory
  and the scenario file import boundary.
- [`CONTRIBUTING.md`](../CONTRIBUTING.md): license, issue/contribution process, and hard boundaries.
- [`AGENTS.md`](../AGENTS.md): engineering and safety rules for every change.
- [`docs/mail-chemistry-plan.md`](mail-chemistry-plan.md): public transformation plan and current
  phase status.
