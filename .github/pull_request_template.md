## Summary

<!-- What changed, and why is it needed? Keep the change focused: one pull request does one thing. -->

## Type of change

- [ ] Simulation rule, engine, or document format
- [ ] Scenario or challenge content
- [ ] Interface, accessibility, or visual polish
- [ ] Browser storage, run history, or scenario files
- [ ] Documentation, roadmap, or contribution policy
- [ ] CI, build, tooling, or dependency change

## Boundaries

- [ ] The change stays simulation-only: no real email delivery, provider API call, account, backend, analytics, telemetry, or paid service.
- [ ] No credentials, personal data, real recipients, message bodies, or provider payloads were added to source, fixtures, logs, browser storage, URLs, or environment variables.
- [ ] The simulation stays deterministic: no `Math.random()` and no wall-clock time for simulation behavior.
- [ ] The failover safety invariant is unchanged or strengthened: failover only after a definitive, non-delivering outcome, and an ambiguous or timed-out acceptance stops the route.
- [ ] Every new or changed source file keeps its `SPDX-License-Identifier: AGPL-3.0-or-later` header and copyright line, and the AGPL §5(d) legal notice and §13 footer source link are intact.
- [ ] New third-party assets or dependencies are none, or are compatible and recorded in `THIRD_PARTY_NOTICES.md` in the same change.

## Verification

<!-- Name each command you actually ran and its actual result. A skipped, unrun, or failed check is not green. -->

- [ ] `corepack pnpm@11.1.3 run format:check`
- [ ] `corepack pnpm@11.1.3 run check:license`
- [ ] `corepack pnpm@11.1.3 run notices:check` (needed when dependencies or the lockfile changed)
- [ ] `corepack pnpm@11.1.3 run lint`
- [ ] `corepack pnpm@11.1.3 run check`
- [ ] `corepack pnpm@11.1.3 run test:unit`
- [ ] `corepack pnpm@11.1.3 run test:integration`
- [ ] `corepack pnpm@11.1.3 run test:coverage`
- [ ] `corepack pnpm@11.1.3 run build`

Commands and results:

<!-- Example: `corepack pnpm@11.1.3 run test:unit` — 42 files, 636 tests passed. -->

## Notes for reviewers

<!-- Screenshots for visual work, known limitations, and anything you could not verify. -->

## Related issues and context

<!-- Link related issues and the public documentation or plan item this change implements. -->
