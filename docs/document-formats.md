# Canonical versioned document formats

Mail-Chemistry writes and reads its simulation data only as versioned JSON documents. This file is the
reference for the canonical schema of each document: its format name, its format version, its
bounded fields, and the rules every reader follows. The code owns the actual validation; this file
records the contract so a future format change cannot drift away from it unnoticed.

The decision for `P6-LOC-03` is that `mail-chemistry.result` is the canonical run-summary schema.
There is no second, smaller "run summary" format: a summary that dropped the attempts, events, or
recorded policies could be mistaken for a reproducible run, and two overlapping formats would let a
reader accept one and reject the other. A compact view such as the run-history row or the
comparison table is a presentation projection of the result record, never a separate document.

## Common envelope

Every document is a JSON object with the same outer shape:

```json
{
  "format": "mail-chemistry.<name>",
  "formatVersion": "1.0.0",
  "<payloadKey>": {}
}
```

- `format` must match the exact format name expected by the reader.
- `formatVersion` must match the exact version the build supports. A different version is an explicit
  `SimulationDocumentError`; an old or future document is never silently reinterpreted.
- The payload key is `scenario`, `result`, `history`, `challenge`, or `progress`, depending on the
  format.
- The whole document is limited to 2,000,000 characters (`MAX_DOCUMENT_LENGTH`) and may nest at
  most 64 levels (`MAX_DOCUMENT_DEPTH`).
- Parsing uses `JSON.parse` only. No document content is ever evaluated, no prototype key is copied
  into a record, and a repeated object key is rejected rather than letting the last value win.
- Every field is read through a bounded reader from `src/lib/simulation/document.ts`: strings have a
  maximum length, collections have a maximum length, integers have a minimum, enums accept only the
  shared domain unions, and numbers must be finite.
- Unknown fields are ignored on read and are absent on write.
- Serialization is canonical: the writer reads its own output back through the strict reader, so the
  same input always produces the same fields in the same order.
- No document carries a credential, a secret, a recipient, or a message body. A scenario's `message`
  is bounded simulation explanation text, not user message content.
- A document is data about the simulation, never a rule of the engine. It can only select an
  outcome, describe a run that happened, or describe a challenge; the failover safety invariant is
  not expressible as a document field.

## Formats

| Format | Version | Payload | Owner | Purpose |
|---|---|---|---|---|
| `mail-chemistry.scenario` | `1.0.0` | `scenario` | `src/lib/simulation/scenario-format.ts` | A scenario definition: id, name, description, scenario version, and bounded outcome steps. |
| `mail-chemistry.result` | `1.0.0` | `result` | `src/lib/simulation/result-format.ts` | The canonical run summary and complete run record: status, identifiers, policies, circuits, seed, attempts, ordered events, latency, final provider, and reason. |
| `mail-chemistry.run-history` | `1.0.0` | `history.runs[]` | `src/lib/simulation/run-history-format.ts` | Up to 10 kept runs, each with its deterministic id, name, configuration, and embedded result record. |
| `mail-chemistry.challenge` | `1.0.0` | `challenge` | `src/lib/simulation/challenge-format.ts` | An authored challenge: scenario, route, seed, policies, controls, outcomes, rules, and hints, checked against the authoring rules. |
| `mail-chemistry.challenge-progress` | `1.0.0` | `progress.completions[]` | `src/lib/simulation/challenge-progress-format.ts` | Up to 64 recorded completions, each naming the challenge, its content version, its replay key, and the points earned. |

### Scenario document (`mail-chemistry.scenario`)

| Field | Type and bound |
|---|---|
| `scenario.id` | string, 1-100 characters, non-empty |
| `scenario.name` | string, 1-200 characters |
| `scenario.description` | string, 1-2,000 characters |
| `scenario.version` | string, 1-50 characters, non-empty |
| `scenario.outcomes` | array of 1-100 steps |
| Pinned step | `outcome` in `ATTEMPT_OUTCOMES`, `failureCategory` in `FAILURE_CATEGORIES` compatible with the outcome, `message` up to 2,000 characters, optional positive `weight`, optional `alternatives` of up to 20 weighted outcomes |
| Behavior step | `{ "resolve": "provider-behavior" }` |

The parsed scenario is also passed through `validateScenarioDefinition` from the engine's own
validation module, so a scenario document can never accept a shape the engine would reject.

A scenario file (`src/lib/simulation/scenario-file.ts`) is the canonical text of an
`mail-chemistry.scenario` document: two-space JSON with a trailing newline. Import refuses a file
larger than 2,000,000 bytes before reading it and passes the text through the same strict reader.
Export derives a safe download name of the form `<sanitized-scenario-id>.mail-chemistry.scenario.json`.
An imported scenario lives only in memory: it is not written to browser storage or run history, and
it is dropped on reset, clear, preset, challenge start, or choosing another scenario.

### Result document (`mail-chemistry.result`) — the canonical run summary

| Field | Type and bound |
|---|---|
| `result.status` | one of `SIMULATION_STATUSES` |
| `result.scenarioId`, `result.scenarioVersion`, `result.engineVersion` | string, up to 100 characters |
| `result.policy` | one of `FAILOVER_POLICIES` |
| `result.retryPolicy` | resolved `maxRetries >= 0`, `backoffMs >= 0`, `jitterMs >= 0`, boolean `retryAmbiguousWithIdempotency` |
| `result.circuitPolicy` | `enabled` boolean, `failureThreshold >= 1`, `recoveryTimeoutMs >= 0`, `successThreshold >= 1` |
| `result.circuits` | up to 500 provider circuit reports: provider id and name, state in `CIRCUIT_STATES`, non-negative failure and success counts |
| `result.seed` | integer `>= 0` |
| `result.attempts` | up to 500 attempt records: numbers `>= 1`, provider id and name, priority `>= 1`, outcome, failure category, delivery state, message and decision reason up to 4,000 characters, decision, nullable non-negative `latencyMs` and `retryDelayMs`, boolean `idempotencyProtected`, and circuit state |
| `result.events` | up to 2,000 ordered events, each checked field by field by `src/lib/simulation/event-format.ts`; a nullable `randomDraw` is a number in `[0, 1)` |
| `result.totalLatencyMs` | integer `>= 0` |
| `result.finalProviderId` | string up to 100 characters, or `null` |
| `result.reason` | string up to 4,000 characters |

The top-level field order above is the canonical order. The checked-in fixture
`tests/fixtures/documents/result-canonical.json` pins it and exercises a seeded alternative, a retry,
an ambiguous stop, a circuit policy, and a fractional random draw.

## Fixtures and tests

- `tests/fixtures/documents/scenario-canonical.json` is a canonical scenario with a weight, an
  alternative outcome, a behavior-free route, and a fixed fallback outcome.
- `tests/fixtures/documents/result-canonical.json` is the exact result the engine produces from that
  scenario with the default fictional route, seed `7`, a retry policy, and a circuit-breaker policy.
- `tests/unit/simulation/canonical-schemas.test.ts` reads both fixtures, writes them back byte for
  byte, reproduces the result fixture from the engine, checks that every scenario in the catalog
  round-trips through the canonical schema, and checks foreign-format, future-version, truncated,
  and prototype-key rejections.
- `tests/fixtures/documents/malicious/` holds the duplicate-key, truncated, foreign-format,
  future-version, oversized-collection, prototype-key, and extra-field fixtures exercised by
  `tests/unit/simulation/malicious-documents.test.ts`. Oversized-document and deep-nesting inputs
  are generated in the test. `docs/browser-storage-threat-model.md` records the threat model and
  the import test plan that uses them.

## Changing a format

- A change that alters which fields are required, accepted, or written increments the document's
  `formatVersion` and updates the fixture, the doc, and the reader together. The previous version
  produces an explicit unsupported-version error.
- A change that alters the engine's observable behavior increments `SIMULATION_ENGINE_VERSION`.
- A content-only edit to a scenario increments that scenario's own `version`, which travels in the
  result record.
- Never add a second document that duplicates an existing payload. Extend the owning format and
  reader instead.
