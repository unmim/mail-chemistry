# Issue labels and triage

Mail-Chemistry uses a small, fixed label set so issues and pull requests stay focused and triage is
predictable. The issue templates apply their type label and `needs-triage` automatically; a
maintainer adds exactly one type label and at least one scope label while triaging, then removes
`needs-triage`.

Repository files never create or change labels on GitHub. A maintainer creates the labels below once
in the repository settings (or with `gh label create`), using the exact names shown. Nothing here
changes any remote resource by itself.

## Type labels

| Label | Use for |
|---|---|
| `bug` | A reproducible defect in the simulator, interface, storage, documents, or documentation |
| `enhancement` | A proposed improvement that fits the simulation-only boundary |
| `feedback` | Beta feedback from the feedback form about clarity, usefulness, or workflow |
| `question` | A usage or design question that is not a defect or a proposal |

## Scope labels

| Label | Use for |
|---|---|
| `scope:simulation` | Engine rules, the delivery lifecycle, scenarios, behavior profiles, retry, the circuit breaker, and result or event records |
| `scope:playground` | Interactive controls, starting points, the route map, the timeline, the result panel, and visual polish |
| `scope:learning` | Incident Room challenges, the Understand layer, the glossary, diagrams, references, and educator guides |
| `scope:storage` | Browser-local preferences, run history, challenge progress, document formats, and scenario files |
| `scope:release` | Licensing, contribution policy, CI, deployment, and the security, privacy, and accessibility reviews |
| `scope:docs` | `README.md`, `SECURITY.md`, the authoring guide, and other reference documents |

## Process labels

| Label | Use for |
|---|---|
| `needs-triage` | A new issue that has not yet been classified; removed once it has a type and a scope label |
| `needs-owner-decision` | Blocked on an explicit owner decision, such as licensing terms, hosting, a paid service, or a security reporting channel |
| `accessibility` | An accessibility defect or improvement; may be added to an issue with any type or scope label |

## Rules

- Label names are lowercase and stable; only scope labels carry the `scope:` prefix.
- An issue has at most one type label and any number of scope labels.
- A label never reclassifies a hard boundary. Real email sending, credentials, personal data,
  accounts, billing, analytics, and paid dependencies stay out of scope whatever label an issue
  carries.
- Security reports never use this flow. Follow the responsible disclosure process in
  [`SECURITY.md`](../SECURITY.md) and do not open a public issue.
