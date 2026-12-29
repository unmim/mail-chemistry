# Third-party notices

Mail-Chemistry is distributed under the GNU Affero General Public License v3.0 or later (SPDX
`AGPL-3.0-or-later`). That license covers the project's own source code only. Every third-party
dependency keeps its own license, and this file records what those licenses are and what Mail-Chemistry
relies on.

This file is a project record, not legal advice.

## What is in this file

- [Direct dependencies](#direct-dependencies) — the packages Mail-Chemistry declares, and why each one
  is used.
- [Transitive dependencies](#transitive-dependencies) — the shape of the wider dependency graph.
- [Platform-specific optional binaries](#platform-specific-optional-binaries) — native binaries that
  ship one build per operating system.
- [Visual assets](#visual-assets) — the inventory of images, icons, fonts, and other bundled assets.
- [Obligations](#obligations) — what Mail-Chemistry does to stay compatible with the licenses above.
- [Regenerating the inventory](#regenerating-the-inventory) — how the machine-generated list is
  produced and checked.

The complete, machine-generated package-by-package list is in
[`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).

## Direct dependencies

All 26 direct dependencies declare permissive licenses. None is copyleft, and none restricts the
AGPL-covered source code.

| Package | Version | Declared license | Why Mail-Chemistry uses it |
|---|---|---|---|
| `next` | 16.2.6 | MIT | App Router framework for the single interactive route |
| `react` | 19.2.8 | MIT | UI runtime |
| `react-dom` | 19.2.8 | MIT | Browser rendering for React |
| `react-server-dom-webpack` | 19.2.8 | MIT | React Server Components payload format used by Next.js |
| `vinext` | 1.0.0-beta.9 | MIT | Next.js-compatible runtime that builds for Cloudflare Workers |
| `@cloudflare/vite-plugin` | 1.54.6 | MIT | Local Cloudflare Workers development and build integration |
| `@stryker-mutator/core` | 10.2.0 | Apache-2.0 | Mutation testing CLI (on-demand dev tool) |
| `@stryker-mutator/vitest-runner` | 10.2.0 | Apache-2.0 | Vitest runner plugin for Stryker |
| `@tailwindcss/postcss` | 4.3.3 | MIT | Tailwind CSS 4 PostCSS integration |
| `@testing-library/jest-dom` | 7.0.1 | MIT | DOM matchers for component tests |
| `@testing-library/react` | 16.3.3 | MIT | Component rendering and interaction helpers |
| `@types/node` | 26.5.0 | MIT | Node.js type declarations for scripts and tooling |
| `@types/react` | 19.2.18 | MIT | React type declarations |
| `@types/react-dom` | 19.2.7 | MIT | React DOM type declarations |
| `@vitejs/plugin-react` | 6.1.1 | MIT | React transform for Vite and Vitest |
| `@vitejs/plugin-rsc` | 0.5.34 | MIT | React Server Components support in the local Vite pipeline |
| `@vitest/coverage-v8` | 4.1.11 | MIT | V8 coverage reporting for the coverage gate |
| `eslint` | 9.39.5 | MIT | Linting |
| `eslint-config-next` | 16.2.6 | MIT | Next.js lint rules |
| `jsdom` | 30.0.1 | MIT | DOM environment for component and integration tests |
| `prettier` | 3.9.10 | MIT | Formatting |
| `tailwindcss` | 4.3.3 | MIT | Utility CSS framework |
| `typescript` | 5.8.3 | Apache-2.0 | Type system and compiler |
| `vite` | 8.2.2 | MIT | Build and test bundler |
| `vitest` | 4.1.11 | MIT | Test runner |
| `wrangler` | 4.130.0 | MIT OR Apache-2.0 | Cloudflare Workers local runtime and deployment tooling |

## Transitive dependencies

The installed graph contains 680 packages: 670 platform-independent packages and 10 native
binaries for the current operating system. The 670 platform-independent packages declare:

| Declared license | Packages |
|---|---|
| MIT | 566 |
| Apache-2.0 | 43 |
| ISC | 21 |
| BSD-3-Clause | 11 |
| BSD-2-Clause | 10 |
| MPL-2.0 | 6 |
| CC0-1.0 | 3 |
| MIT OR Apache-2.0 | 3 |
| BlueOak-1.0.0 | 2 |
| MIT-0 | 2 |
| 0BSD | 1 |
| CC-BY-4.0 | 1 |
| Python-2.0 | 1 |

Every one of these licenses is compatible with distributing Mail-Chemistry under the AGPL. The only
obligations that carry real weight are the notice-retention duties of MIT, ISC, BSD, Apache-2.0,
BlueOak, and Python-2.0, and the file-level obligations of the MPL-2.0 packages. Mail-Chemistry does
not modify any dependency source, so no MPL-covered file is changed and no additional source
disclosure is triggered by the dependency graph itself. Two entries deserve a specific note:

- `caniuse-lite` is the only CC-BY-4.0 package in the graph. It is a build-time browser
  compatibility data set; its data is not included in the application bundle.
- `argparse` is the only Python-2.0 package in the graph. It is a JavaScript port of Python's
  `argparse` that carries the Python license, and it is used as ordinary JavaScript.

This is an inventory of the licenses the packages **declare**. It is not a compliance audit: it does
not verify each dependency's license text, does not review custom clauses that some projects add in
their README files, and does not confirm that a dependency's own dependencies are accounted for.
Before public distribution the owner must still retain the upstream notices and confirm the
obligations that apply to the exact versions being shipped.

## Platform-specific optional binaries

Some dependencies ship one native binary per operating system and CPU. Only the build matching the
current platform is installed, so the inventory lists each family once:

| Package family | Declared license |
|---|---|
| `@cloudflare/workerd-*` | Apache-2.0 |
| `@esbuild/*` | MIT |
| `@img/sharp-*` | Apache-2.0 AND LGPL-3.0-or-later |
| `@next/swc-*` | MIT |
| `@rolldown/binding-*` | MIT |
| `@tailwindcss/oxide-*` | MIT |
| `@unrs/resolver-binding-*` | MIT |
| `lightningcss-*` | MPL-2.0 |

The `@img/sharp-*` binaries are the only optional dependency family with a copyleft license
component (LGPL-3.0-or-later). The `lightningcss-*` binaries are licensed MPL-2.0, which is weak
copyleft. Both families are used unmodified, as separate binary packages, and neither is linked
into the AGPL-covered source code.

## Visual assets

Mail-Chemistry bundles no images, icons, fonts, audio, or video in its application build. The
repository's documentation includes four first-party PNG screenshots of this project's own interface
under `docs/accessibility/` (see [`ACCESSIBILITY.md`](ACCESSIBILITY.md#captured-screenshots)).
They are captured evidence of an accessibility review, are not shipped in the application bundle,
and contain no third-party asset.

| Asset class | Inventory | License position |
|---|---|---|
| Application images and illustrations | None | Not applicable |
| Documentation screenshots | Four first-party PNGs in `docs/accessibility/` | Captures of this project's own interface; no third-party asset or license |
| Icon sets | None — the interface uses text and CSS shapes only | Not applicable |
| Font files | None | Not applicable |
| Audio and video | None | Not applicable |
| Third-party screenshots | None | Not applicable |

`src/app/globals.css` names `Inter` first in the CSS `font-family` stack. Mail-Chemistry does **not**
bundle the Inter font files, so no font license is triggered; the stack falls back to the system UI
font when Inter is not installed on the reader's machine.

If a font, icon set, illustration, or screenshot is added later, the owner must record its source,
version, and license in this file before the asset ships, and add the required attribution to the
interface. See [`TRADEMARK.md`](TRADEMARK.md) for the policy that governs those assets.

## Obligations

| Obligation | Source of the obligation | How Mail-Chemistry satisfies it |
|---|---|---|
| Keep copyright and license notices | MIT, ISC, BSD, Apache-2.0, BlueOak, Python-2.0 | Dependencies are installed from their published packages, which carry their own notices; the project does not strip or relicense them |
| Keep license texts with distributed copies | AGPL §4, MIT, ISC, BSD, Apache-2.0 | `LICENSE` ships with the repository, and the dependency graph ships unmodified with its own license files |
| Disclose modifications to MPL-covered files | MPL-2.0 | Mail-Chemistry does not modify dependency sources, so no modified MPL file is distributed |
| Do not imply endorsement by dependency authors | Trademark principles | The interface names only fictional simulated providers; no dependency is presented as endorsing Mail-Chemistry |

## Regenerating the inventory

```bash
pnpm run notices:generate
```

The generator reads the installed dependency graph, normalizes each package's declared license, and
writes `THIRD_PARTY_LICENSES.md`. CI runs `pnpm run notices:check`, which fails when the committed
inventory no longer matches the installed graph, so the attribution record cannot silently drift away
from the dependency set that actually ships.

The inventory is regenerated after any dependency or lockfile change, as part of the dependency
review described in [`CONTRIBUTING.md`](CONTRIBUTING.md).
