# Accessibility

Mail-Chemistry is a browser-based, simulation-only learning lab. Accessibility is part of the
interface: controls should work from the keyboard, every status should be available as text, and no
explanation may depend on color or motion alone.

This document summarizes what has been checked, the known limitations, and how to report a barrier.
It is an engineering statement, not a formal WCAG certification or legal conformance claim. The
current review was last verified against the production build on 2026-12-18.

## Scope

The review covers the landing page and legal notice, the experiment controls, beginner starting
points, the Incident Room, the route map, the provider list and profile editor, the simulation
result, the message timeline, run history and comparison, the Understand layer (glossary, diagrams,
references), the educator guides, the scenario file controls, and the footer.

Checks use WCAG thresholds for text and non-text contrast, keyboard access, accessible names,
heading structure, status announcements, zoom and reflow, and reduced motion.

## Verified behavior

### Keyboard and focus

- Interactive controls are native `button`, `a[href]`, `input`, `select`, and `summary` elements in
  document order; click handlers do not sit on non-interactive elements.
- Tab order matches the visual order and no positive `tabindex` is used. The Understand disclosure
  uses `tabindex="-1"` only as a focus target for contextual links.
- Keyboard focus is visible on every control with a 3 px outline and 3 px offset. A contextual link
  opens the named Understand concept and moves focus to it.

### Names, structure, and announcements

- The page has one `h1` and never skips a heading level. Every control in the rendered accessibility
  tree has a non-empty accessible name; automated tests check controls and labeled inputs across the
  full page.
- Panels are `section` elements named by their heading; related controls are grouped with
  `fieldset`/`legend` or `role="group"`; provider enable checkboxes include their visible state in
  their accessible name.
- Results are announced through polite live regions (`role="status"`), errors use `role="alert"`,
  and every status, delivery state, failure category, health state, and timeline entry is written
  as text. Color is never the only carrier of meaning.
- External reference links open in a new tab with `rel="noopener noreferrer"` and include
  "(opens in a new tab)" in their accessible name. The document declares `lang="en"`.

### Contrast

Representative measurements from the palette (WCAG relative-luminance formula):

| Pair | Ratio | Threshold | Result |
|---|---|---|---|
| Body text on page / panel | 15.07:1 / 16.46:1 | 4.5:1 | Pass |
| Secondary text on page / panel | 5.70:1 / 6.23:1 | 4.5:1 | Pass |
| Link on page / panel | 8.43:1 / 9.21:1 | 4.5:1 | Pass |
| Error / warning text | 6.28:1 / 5.79:1 | 4.5:1 | Pass |
| Focus indicator on page / panel | 8.43:1 / 9.21:1 | 3:1 | Pass |
| Control border on field / panel | 3.95:1 / 3.89:1 | 3:1 | Pass |

Disabled controls use reduced opacity and are exempt from contrast minimums; they remain named and
expose their state through native controls.

### Zoom, reflow, and motion

- At 1280 x 900, 640 CSS px (200% zoom equivalent), and 320 CSS px (400% zoom equivalent), the
  document width equals the viewport width in both the initial and populated states, with no
  horizontal scrollbar. The layout adapts across the 1040 px, 820 px, 700 px, and 560 px
  breakpoints.
- `prefers-reduced-motion: reduce` sets transition and animation durations to `0.01ms`, clears
  delays, and uses `scroll-behavior: auto`. Animations end in the complete content state; diagrams
  are static semantic HTML.
- The beginner path leads with the plain-language promise and simulation-only notice, hides
  advanced controls behind one unchecked toggle, and progressively discloses the Understand layer.
  Results always identify themselves as simulated.

## Known limitations

- The interface has been checked by automated tests and a headless Chromium pass over the rendered
  accessibility tree, but not yet by a person using a real screen reader (NVDA, JAWS, VoiceOver, or
  TalkBack). A human screen-reader pass is recommended for result announcements, glossary
  expansion, Understand-link focus, the scenario file control, and challenge outcomes.
- Zoom and reflow were measured by shrinking the CSS viewport to the 200% and 400% equivalents, not
  by pressing browser zoom on a physical display. A manual zoom and classic-scrollbar check is
  recommended.
- The screenshots under `docs/accessibility/` are captured evidence of the review, not a visual
  regression suite. Re-run contrast checks and recapture them after any visual change.
- No formal WCAG audit or certification has been performed.

## Accessibility checks in the repository

- `tests/unit/app/accessibility.test.ts` checks palette contrast ratios, focus indicators,
  reduced-motion rules, and narrow-layout rules.
- `tests/integration/playground.test.tsx` covers accessible names, labeled inputs, heading order,
  live regions, glossary state, provider toggle names, priority groups, Understand focus movement,
  educator guides, and scenario file controls.
- `tests/unit/app/presentation.test.ts` covers the workbench grid, stacking breakpoints, settle
  animation, and reduced-motion delays.
- `tests/helpers/accessibility.ts` provides shared helpers for accessible names and heading levels.

## Reporting an accessibility issue

Open an issue in the [GitHub issue tracker](https://github.com/unmim/mail-chemistry/issues) with the
browser and operating system, steps to reproduce, and what you expected. Use simulated data only;
never include credentials, real sender or recipient addresses, or message contents. Security
vulnerabilities should follow [`SECURITY.md`](SECURITY.md) instead of a public issue.

## Captured screenshots

- [`playground-first-view-1280.png`](docs/accessibility/playground-first-view-1280.png) — the
  default page at 1280 x 900 with the Run action in the first viewport.
- [`playground-1280.png`](docs/accessibility/playground-1280.png) — the populated page at
  1280 x 900, desktop layout.
- [`playground-320.png`](docs/accessibility/playground-320.png) — the populated narrow layout at
  320 x 900.
- [`playground-educator-1280.png`](docs/accessibility/playground-educator-1280.png) — the educator
  panel with an open guide and its reproducible scenario reference.
