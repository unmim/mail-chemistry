# Browser-storage threat model and malicious-import test plan

This file is the `P6-LOC-06` record, updated when `P6-LOC-04` added optional scenario file export
and import. It covers the data Mail-Chemistry keeps in the browser today, the scenario file boundary,
the hazards each boundary faces, and the tests that show the mitigations hold.

The application is local-first and simulation-only: it has no account, no backend, no database, no
credential input, and no runtime network requests. That removes whole classes of risk, but the
browser is still a shared environment, so restored values and imported documents are treated as
untrusted input.

## Stored data inventory

Only three non-sensitive records are written to `window.localStorage`. They use separate keys so
one record cannot overwrite another, and every write goes through `src/lib/storage/`.

| Key | Owner | Read limit | Maximum entries | Contents |
|---|---|---|---|---|
| `mail-chemistry.preferences.v1` | `src/lib/storage/preferences.ts` | 16,384 characters | fixed provider list | Scenario id, seed, retry and circuit-breaker settings, interface depth, and the three fictional providers' enablement, priority, and optional edited behavior profile |
| `mail-chemistry.runs.v1` | `src/lib/storage/run-history.ts` | 512,000 characters | 10 kept runs | A deterministic run id, a user-chosen name, the run configuration, and the embedded `mail-chemistry.result` record |
| `mail-chemistry.progress.v1` | `src/lib/storage/challenge-progress.ts` | 16,000 characters | 64 completions | Challenge id, challenge content version, deterministic replay key, and points earned |

No cookie, IndexedDB, Cache Storage, session storage, service worker, or URL parameter carries state.
No record has a field for a real recipient, a message body, a credential, or a secret. The only
"message" fields in a result or scenario are bounded simulation explanation text. The UI discloses
the same-origin storage boundary in the run-history panel and offers **Clear local data**, which
removes only Mail-Chemistry's three keys.

An imported scenario is deliberately not a stored record. It lives only in the playground's
component state until the page reloads or the user resets the playground, clears local data, loads
a starting point or challenge, or chooses another scenario. Keeping a run of an imported scenario
is refused explicitly, because the kept run format stores only a scenario id and the imported
definition is not persisted. Export writes a file to the user's device through a browser download;
it writes nothing to storage.

## Trust boundaries

1. **Same-origin browser storage.** Any script running on the same origin can read, replace, or
   delete Mail-Chemistry's keys. The record is therefore untrusted input when restored, and it is not
   confidential against other same-origin code.
2. **Document parsing.** Every stored document and every imported scenario file is a JSON string
   that enters `readDocumentPayload` in `src/lib/simulation/document.ts` or a bounded preference
   reader. Its syntax, envelope, version, field types, duplicate keys, nesting depth, and collection
   sizes are checked before any value is used. No document is evaluated as code.
3. **Scenario import and export (`P6-LOC-04`).** A scenario file chosen by the user enters through
   `ScenarioFiles.tsx` as untrusted text. Its byte size is checked against
   `MAX_SCENARIO_FILE_BYTES` (2,000,000) before it is read, then it is read with `file.text()` and
   passed to `parseScenarioFile`, which delegates to the strict `parseScenario` reader. On failure
   the explicit error is shown and no state changes. On success the scenario lives only in
   component memory. Export renders the canonical `mail-chemistry.scenario` text to a temporary Blob
   download with a filename derived safely from the scenario id, then revokes the object URL.
   Neither the filename nor the file text is ever treated as HTML, a URL, or code.

## Hazards and mitigations

| Hazard | Example | Mitigation | Evidence |
|---|---|---|---|
| Oversized input | A multi-megabyte JSON file or stored string | Character limits before parsing: 2,000,000 for documents, 16,384 for preferences, 512,000 for run history, 16,000 for progress; collection limits on every array | `malicious-documents.test.ts` oversized document and collection cases; storage unit tests for oversized values |
| Deep nesting | Thousands of nested arrays or objects to exhaust the stack | `MAX_DOCUMENT_DEPTH` of 64 is enforced by the strict scanner after `JSON.parse` | `malicious-documents.test.ts` nesting case |
| Duplicate keys | Two `formatVersion` or `status` keys where the last hides an invalid value | The strict scanner rejects any repeated object key, including a key spelled with a JSON escape | `malicious-documents.test.ts` duplicate, escaped-duplicate, and nested-duplicate cases |
| Unknown or future version | A document from a later build | Exact format and `formatVersion` match; mismatch is an explicit `SimulationDocumentError` | `malicious-documents.test.ts` future-version case; format unit tests |
| Foreign format | A result envelope carrying a scenario payload | The expected `format` name and payload key are checked before reading fields | `malicious-documents.test.ts` wrong-format case |
| Malformed JSON or field types | Truncated file, string where an integer is required, unknown enum value | `JSON.parse` failure and every typed reader produce an explicit error; no default is substituted for a document | `malicious-documents.test.ts`, `canonical-schemas.test.ts`, format unit tests |
| Prototype pollution | A `__proto__` key in a document or stored preference | Readers copy only named fields into fresh objects; unknown keys are dropped; no untrusted object is spread or merged into a prototype | `malicious-documents.test.ts` and `canonical-schemas.test.ts` prototype-key cases; preferences parser reads named fields only |
| Hidden sensitive data | Extra `apiKey`, `recipient`, or `messageBody` fields in a scenario file | The schema has no such fields; unknown fields are ignored and are absent from canonical serialization; no UI collects such data | `malicious-documents.test.ts` extra-fields case |
| Script injection through text | A scenario name or message containing HTML or script text | Text is stored as bounded strings and rendered only as React text nodes; the source never uses `dangerouslySetInnerHTML`, `eval`, or `new Function` | Source review; every label is rendered through JSX expressions |
| Corrupted stored record | Edited or truncated localStorage value | Storage readers catch `SimulationDocumentError` and report the record as unreadable without overwriting it; an unusable provider behavior profile is dropped while the rest of the preference record is kept | Storage unit tests; preferences tests |
| Storage unavailable or full | Private-mode or quota errors on read/write | Every storage access is wrapped in `try`/`catch`; a failed read reports unreadable, a failed write reports that the record could not be saved, and the app keeps running | Storage unit tests; integration tests |
| Clearing too much or too little | A clear action deleting unrelated origin data or missing a key | **Clear local data** removes exactly the three Mail-Chemistry keys; a kept run can also be removed individually or all kept runs cleared together | Integration tests for clear and remove; storage unit tests |
| Rules changed by data | A scenario or result document that claims a different failover behavior | Documents are data only: a scenario selects existing outcomes, a result describes what happened, and no field can change the engine's failover safety rule | Schema reference (`docs/document-formats.md`); engine and challenge coverage tests |
| Shared-origin confidentiality | Another script on the same origin reads kept runs | Kept runs hold only simulation data and non-sensitive preferences; the panel discloses the same-origin boundary and provides clearing | Run-history disclosure integration test; this model |
| Oversized scenario file | A multi-megabyte file chosen at the import control | The byte size is checked before reading; the strict reader also enforces the character limit | `scenario-file.test.ts`; integration test for the oversized file |
| Imported scenario persisted invisibly | An imported file silently written into preferences or run history | Imported scenarios live only in component state; keeping a run of one is refused explicitly; reset, clear, preset, challenge start, and scenario change drop it | Integration tests for import, clear/reset/challenge drop, and refused keep; this model |
| Active content through a filename or scenario text | A scenario named with HTML or a download name containing paths | Text is rendered as React text nodes; the download filename is reduced to lowercase `a-z`, `0-9`, and hyphens | `scenario-file.test.ts` filename cases; source review |

### Residual risks accepted for the MVP

- Other scripts on the same origin can read the stored records; they contain no credentials,
  recipients, or message content, so this is disclosed rather than prevented.
- The interface stores data with JavaScript, so a scripting-disabled browser cannot persist
  preferences, kept runs, or progress; the app still runs without storage.
- A user can edit their own browser storage to any syntactically valid value. The readers reject
  unusable records or drop unusable optional fields, so tampering cannot make a simulated result
  look like a real delivery or change an engine rule.

## Malicious-import test coverage

Checked-in fixtures live under `tests/fixtures/documents/malicious/` and are exercised by
`tests/unit/simulation/malicious-documents.test.ts` and through the scenario file entry point in
`tests/unit/simulation/scenario-file.test.ts`. Oversized-document and deep-nesting inputs are
generated in the test so the repository does not carry a multi-megabyte blob. The integration suite
in `tests/integration/playground.test.tsx` drives the actual file control with malformed,
duplicate-key, future-version, oversized, cancelled, and unreadable files, and with storage clearing.

| Case | Fixture | Expected result |
|---|---|---|
| Duplicate top-level key | `duplicate-key.json` | Rejected: more than one `formatVersion` |
| Duplicate escaped key | Generated in test | Rejected as a duplicate of `formatVersion` |
| Duplicate nested key | Generated in test | Rejected as a duplicate of `version` |
| Truncated JSON | `truncated.json` | Rejected: not valid JSON |
| Foreign format | `wrong-format.json` | Rejected: not a scenario document |
| Future version | `future-version.json` | Rejected: unsupported format version |
| Oversized collection | `too-many-outcomes.json` | Rejected: more than 100 outcomes |
| Oversized document | Generated in test (2,000,001 characters) | Rejected before parsing |
| Excessive nesting | Generated in test (64+ levels) | Rejected: nesting limit |
| Prototype-polluting key | `prototype-key.json` | Key dropped; prototype untouched |
| Placeholder secret and recipient fields | `extra-fields.json` | Fields dropped; not present in serialized document |

The `P6-LOC-04` implementation satisfies each safeguard:

1. The file byte size is checked before reading; the filename and text are only data, never HTML,
   a URL, or code.
2. The text goes through `parseScenarioFile`; any error shows the explicit
   `SimulationDocumentError` message and changes no state.
3. An imported scenario is never written to localStorage or run history, and reset, clear local
   data, a preset, a challenge start, or another scenario drops it.
4. Export and import use the canonical `mail-chemistry.scenario` document; every rejection fixture is
   covered through the strict reader and file entry point, and placeholder secret, recipient, and
   prototype fields are dropped.
5. The Scenario files section explains before the file control that files stay in this browser,
   are read as simulated data, and never contact a server or provider.
6. Cancellation, unreadable files, malformed, duplicate-key, future-version, and oversized files,
   clearing imported data, and the privacy disclosure are covered by integration tests; the
   controls are native and labeled.

The Scenario files controls are the only file picker in the application. There is still no remote
call, no storage write of imported data, and no scenario code execution.
