# Contributing to Mail-Chemistry

Thanks for helping make email failover decisions easier to understand. Mail-Chemistry is a free,
local-first, simulation-only browser application: it explains when falling back to another provider
is safe, and it never sends real email.

This document describes how to contribute. It is a project policy, not legal advice.

## Issues

Bug reports, feature ideas, and beta feedback are welcome through GitHub Issues using the templates
in [`.github/ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE). Triage labels and rules live in
[`.github/labels.md`](.github/labels.md).

A useful issue includes:

- what you expected to happen and what actually happened;
- clear steps to reproduce, or a minimal example (scenario, route, seed, or challenge) using
  simulated data only;
- the area concerned: the simulator or Free Lab, Incident Room challenges or the mission campaign,
  scenario files, kept runs, browser storage, the Understand layer (glossary, diagrams, references),
  the educator guide, documentation, or build/CI/tooling;
- your browser and operating system, and for a local build the Node.js and pnpm versions you used.

Please never include API keys, provider credentials, webhook signing secrets, real sender or
recipient email addresses, message contents, provider payloads, browser storage contents, or
personal data. Mail-Chemistry uses fictional providers and simulated examples; do not paste real
logs unless you have redacted tokens and headers. Do not include security vulnerability details in
an issue (see [Security reports](#security-reports) below).

## Pull requests

External pull requests are **not accepted for now**. This is a small project maintained in free
time; unsolicited patches add review and security burden that the maintainer cannot currently
sustain. You are welcome to open an issue that describes the problem or the change you would like
to see, including proposed scenario, mission, or documentation changes.

If you fork the project, you are free to maintain your own fork under the terms of the GNU Affero
General Public License v3.0 or later (`AGPL-3.0-or-later`; see [`LICENSE`](LICENSE)). A fork must
keep the AGPL §5(d) legal notices and the §13 source link, and must follow
[`TRADEMARK.md`](TRADEMARK.md): you may state that it is based on or a fork of Mail-Chemistry, but
must not imply official status or endorsement, or use the Mail-Chemistry branding as your own.

## License and inbound terms

Mail-Chemistry is licensed under `AGPL-3.0-or-later`. Accepted contributions are licensed
**inbound = outbound** under the same terms, with **no CLA and no DCO sign-off**. You keep your
copyright and grant everyone the same AGPL permissions for your contribution, including the AGPL §13
source-offer duty for modified versions operated over a network. The owner does not automatically
gain the right to relicense a contribution under a separate commercial license or dual-license the
project later.

Do not add code, fonts, images, icons, data, or other third-party material unless you have the right
to license it under AGPL-3.0-or-later and can say where it came from. Any new dependency or asset
must be compatible with AGPL-3.0-or-later, and its source, version, and license must be recorded in
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) in the same change.

## Security reports

Do not report vulnerabilities through public issues, pull requests, discussions, or social media.
Follow [`SECURITY.md`](SECURITY.md):

- If the repository's **Security** tab offers **Report a vulnerability**, use GitHub's private
  vulnerability reporting form.
- If that form is not available, do not post details publicly; contact the repository owner through
  their GitHub profile and ask for a private channel. `SECURITY.md` records whether GitHub private
  vulnerability reporting has been verified as enabled.

Never include credentials, real recipient data, message contents, or provider payloads in a public
issue, fixture, log, or pull request. In a private report, include the affected build, steps to
reproduce with simulated data, the observed impact, and any suggested mitigation.

## Development

[`README.md`](README.md) documents local setup in **Prerequisites**, **Installation**, **Local
development**, and **Commands**. Mail-Chemistry requires no account, database, secret, environment
file, or external service.

The prerequisites are Node.js 22.22.2+, 24.15.0+, or 26+, and pnpm 11.1.3:

```bash
corepack enable
corepack prepare pnpm@11.1.3 --activate
pnpm install --frozen-lockfile
pnpm dev
```

The quality commands are all run from the repository root. A documentation-only change still runs
`format:check` and `check:license` and states exactly what was run and what was not.

```bash
pnpm run format:check
pnpm run check:license
pnpm run notices:check
pnpm run lint
pnpm run check
pnpm run test:unit
pnpm run test:integration
pnpm run test:coverage
pnpm run build
```

`pnpm run notices:check` matters when dependencies or the lockfile change; run
`pnpm run notices:generate` and include the regenerated `THIRD_PARTY_LICENSES.md` with the change.
`pnpm run test:mutation` is an on-demand test-adequacy check, not a normal CI gate; see
[`AGENTS.md`](AGENTS.md#mutation-testing-and-test-adequacy). Scenario and challenge authoring rules
are in [`docs/scenario-authoring.md`](docs/scenario-authoring.md).

The production build (`pnpm run build`) writes the static export to `dist/client/` and still emits
the Workers bundle to `dist/server/`. Deployment is automated by the GitHub Actions workflows in
`.github/workflows/` to Cloudflare Pages for `main` (production) and `staging` (staging); they only
run after the owner configures the Cloudflare Pages projects, GitHub environments, and environment
secrets described in [`docs/deployment.md`](docs/deployment.md). Forks do not inherit those secrets
and cannot deploy to the upstream projects.

## Project boundaries

These are not preferences. A change that violates them will not be accepted.

- **Simulation only.** Do not add real email sending, provider API calls, webhooks, or
  message-content handling. Real integrations require an explicit product and security design first.
- **No credentials or personal data.** Never add API keys, secrets, recipient addresses, message
  bodies, or analytics/telemetry to source, fixtures, logs, browser storage, URLs, or public
  environment variables.
- **Deterministic simulation.** Do not use `Math.random()` or wall-clock time for simulation
  behavior. Randomness must come from an injected, seeded source, and identical inputs must
  reproduce identical output.
- **Safe failover.** Failover is allowed only after a definitive, non-delivering outcome. An
  ambiguous or timed-out acceptance stops the sequence. Do not weaken an assertion to make a
  scenario pass.
- **Legal notices stay.** Every source file keeps its `SPDX-License-Identifier: AGPL-3.0-or-later`
  header and copyright line, and the interactive interface keeps its AGPL §5(d) legal notice and the
  §13 source link.
- **No incompatible additional terms.** Do not add a license, EULA, or usage restriction that
  narrows the rights AGPL grants.
- **No unrelated churn.** Avoid drive-by refactors, dependency upgrades, and broad reformatting.
