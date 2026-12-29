# Free-tier deployment and rollback plan

This file is the `P7-REL-06` plan. It records how Mail-Chemistry reaches Cloudflare's free tier,
what the build produces, which workflows deploy, and how to roll back. It is a plan, not a
deployment: no command in this file was run against Cloudflare, and no deployment, rollback, or
remote change was performed. Deploying is an owner-authorized action.

Cloudflare Pages is the hosting target. The GitHub Actions workflows
`.github/workflows/deploy-production.yml` and `.github/workflows/deploy-staging.yml` build the
static export on GitHub and upload `dist/client/` to two separate Cloudflare Pages projects with
`wrangler pages deploy`:

- `deploy-production.yml` deploys the `mail-chemistry` Pages project from `main`.
- `deploy-staging.yml` deploys the `mail-chemistry-staging` Pages project from `staging`.

Both Pages projects are Direct Upload targets (not connected to Cloudflare's Git integration), so
only the workflows deploy the site and Cloudflare does not run a second build. No workflow deploys a
Worker. The same build still emits the Workers bundle to `dist/server/` for local and manual use;
that manual fallback is documented at the end.

## Static hosting on Cloudflare Pages

Mail-Chemistry is simulation-only and browser-local: it has no Server Actions, route handlers,
middleware, dynamic APIs, runtime `fetch`, `next/image`, `public/` assets, or environment variables
(see `docs/mail-chemistry-plan.md` Section 1.2). The only server behavior is the pre-render of the
single route `/`, so a static export is the natural hosting shape.

### Configuration and local verification

`next.config.mjs` in the repository root sets `output: "export"`, `trailingSlash: true`, and
`images: { unoptimized: true }`. It sets no `basePath`, because Pages serves the site at the root of
its `*.pages.dev` subdomain. `pnpm build` (`vinext build`) is the export build; there is no separate
`build:static` script.

Local verification (2026-12-29, no Cloudflare account or deployment involved):

- `pnpm build` exits 0, reports "Pre-rendering all routes (output: 'export')", and writes the 17-file
  export to `dist/client/` (`index.html`, `404.html`, `404/index.html`, `_headers`, `index.txt`,
  manifests, and the hashed `_next/static/*` CSS and JS assets) while still emitting the Worker
  bundle to `dist/server/`.
- `dist/client/index.html` contains the brand, the simulation notice, the AGPL Section 5(d) legal
  notice, and the Section 13 "Source code" link.
- Serving `dist/client/` with a local static server: `GET /` returns 200, an unknown path returns
  404 with the generated `404.html`, and the hashed CSS and JS assets return 200.
- The browser bundle contains no `process.env` reference and no secret.

Pages honors the generated `_headers` file (immutable caching for `/_next/static/*`), the
`404.html` not-found page, and the trailing-slash routes; no `_redirects` file is needed for the
single `/` route. Deployments use only the free plan.

### Workflow deployment

| Setting | Production | Staging |
|---|---|---|
| Workflow | `deploy-production.yml` | `deploy-staging.yml` |
| Trigger | Push to `main` (ignoring `**.md`, `LICENSE`, `.gitignore`), or manual dispatch | Push to `staging` (same ignore list), or manual dispatch |
| Branch guard | Both jobs require `github.ref == 'refs/heads/main'` | Both jobs require `github.ref == 'refs/heads/staging'` |
| GitHub environment | `production` | `staging` |
| Cloudflare Pages project | `mail-chemistry` | `mail-chemistry-staging` |
| Pages project production branch | `main` | `staging` |
| Build | Node.js 22.22.2, pnpm 11.1.3, `pnpm install --frozen-lockfile`, full gates, `pnpm run build` | Same |
| Upload command | `pnpm exec wrangler pages deploy dist/client --project-name=mail-chemistry --branch=main` | `pnpm exec wrangler pages deploy dist/client --project-name=mail-chemistry-staging --branch=staging` |
| GitHub environment secrets | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` |
| Optional environment variable | `PRODUCTION_URL` enables the smoke check | `STAGING_URL` enables the smoke check |
| Expected default URL | `https://mail-chemistry.pages.dev` | `https://mail-chemistry-staging.pages.dev` |
| Runtime environment variables, bindings, secrets | None | None |

The workflows build and deploy from GitHub Actions, so Cloudflare's Pages build image is not used.
There is no need to set `PNPM_VERSION`, `NODE_VERSION`, a build command, or an output directory in
the Cloudflare dashboard; those settings belonged to the earlier Git-integration plan. The
`cloudflare` credentials exist only in the GitHub environment to publish static files and are never
passed to the built application, which reads no environment variable.

### One-time owner setup

1. Create a Cloudflare API token with **Account → Cloudflare Pages → Edit** permission, and copy
   the account ID from the Cloudflare dashboard. Do not commit either value.
2. Create the two Pages projects as **Direct Upload** projects (do not use **Connect to Git**, or
   Cloudflare will also build and deploy the repository), with the production branches set as
   above. Either use the dashboard (**Workers & Pages → Create → Pages → Direct Upload**) or
   authenticate Wrangler locally and run:

   ```bash
   corepack pnpm@11.1.3 install --frozen-lockfile
   corepack pnpm@11.1.3 exec wrangler login
   corepack pnpm@11.1.3 exec wrangler pages project create mail-chemistry --production-branch=main
   corepack pnpm@11.1.3 exec wrangler pages project create mail-chemistry-staging --production-branch=staging
   ```

3. In the GitHub repository, open **Settings → Environments** and create `production` and
   `staging`. Add the environment secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to
   each. Optionally add environment variables `PRODUCTION_URL` and `STAGING_URL` to enable the smoke
   checks, and add a required reviewer to `production` so a production deployment waits for
   approval. No GitHub Actions secret is needed for `ci.yml`, which stays read-only.
4. Commit and push `main` (and optionally a `staging` branch). Pushing `main` runs `ci.yml` and
   `deploy-production.yml`; pushing `staging` runs `ci.yml` and `deploy-staging.yml`. Manual runs
   are available from **Actions → Deploy Production / Deploy Staging → Run workflow** on the
   matching branch. If the environment secrets or Pages projects are not configured yet, the deploy
   job fails without deploying; configure them and rerun it.
5. Smoke check the deployed URL: `GET /` returns 200; the page shows the simulation notice, the
   AGPL Section 5(d) legal notice, and the working "Source code" link; a mission runs; the browser
   console shows no errors and no network request leaves the page origin.

### Rollback

- In the Cloudflare dashboard, open the Pages project, go to **Deployments**, browse
  **All deployments**, open the three-dot actions menu for the last known-good production
  deployment, choose **Rollback to this deployment**, and confirm. Preview deployments are not valid
  rollback targets.
- Alternatively, revert the offending commit on `main` and push; the production workflow rebuilds
  and uploads the reverted state. Manual dispatch on `main` redeploys the current `main` commit.
- Rollback reverts the deployed site, not the repository; a later push deploys again as usual. The
  same dashboard rollback path applies to the staging project.

### Known local-tooling limitation

`pnpm exec wrangler pages dev dist/client` could not serve the export with the pinned wrangler
4.130.0 on 2026-12-29: it rejects `--project-name` as an unknown argument, and without it the local
Pages shim fails with a missing `.wrangler/tmp/bundle-.../middleware-insertion-facade.js` module
imported from `pages-shim.js`. Wrangler itself reports that 4.177.0 is available. This affects only
the local Pages emulator, not the static files or Pages' production serving; the export was
verified with a plain local static server instead. Re-check with a newer wrangler only if local
Pages emulation is needed.

## GitHub Actions workflows

- `ci.yml` — the full quality-gate suite on pull requests to `staging`/`main` and on pushes to both
  branches. It uses no secret; read-only permissions.
- `deploy-production.yml` — push to `main` (or manual dispatch from `main`): the full gates, then
  the `production` environment-gated deploy uploads `dist/client/` to the `mail-chemistry` Pages
  project and smoke-checks `GET /` when `PRODUCTION_URL` is set.
- `deploy-staging.yml` — push to `staging` (or manual dispatch from `staging`): the full gates,
  then the `staging` environment-gated deploy uploads `dist/client/` to the
  `mail-chemistry-staging` Pages project and smoke-checks `GET /` when `STAGING_URL` is set.
- `mutation.yml` — manual dispatch only; runs `pnpm run test:mutation` and uploads
  `reports/mutation/` as a workflow artifact. Not a CI gate.

Both deploy jobs guard on the branch ref (`if: github.ref == 'refs/heads/...'`) so a manual
dispatch from another branch cannot deploy unreviewed code. Third-party actions are pinned to full
commit SHAs. No secret, token, or account ID is committed; the application needs none; and a
deployment remains an owner-authorized action because the environments, required reviewers, and
protected branches sit under owner control.

## Manual Workers fallback (not automated)

The build still emits the vinext server bundle because `vite.config.js` uses
`@cloudflare/vite-plugin` and the repository-root `wrangler.jsonc` configures a Worker named
`mail-chemistry`. The repository's deploy workflows no longer deploy it. These steps are a manual
fallback only if the owner later chooses Workers instead of Pages.

- `dist/server/` contains the Worker entry `index.js` and a generated `wrangler.json` that points at
  the source config in the repository root (`main: "index.js"`, `assets.directory: "../client"`,
  `no_bundle: true`, `compatibility_date: "2026-09-15"`, `nodejs_compat`,
  `assets.not_found_handling: "none"`, with no bindings, vars, or secrets).
- The Worker is stateless and has no database, KV, D1, R2, queues, cron triggers, bindings, or
  secrets. Free-plan limits checked against Cloudflare's Workers pricing and limits docs on
  2026-12-18: 100,000 Worker requests per day, 10 ms CPU time per invocation, 128 MB memory, 64 MiB
  Worker size, 20,000 static asset files per version, 25 MiB per asset file, and 30 days of version
  retention for rollback.
- Before a manual deployment, the owner must authorize it, the full quality gates must be green,
  and `corepack pnpm@11.1.3 exec wrangler deploy --config dist/server/wrangler.json --dry-run` must
  validate the generated configuration without uploading. Verified locally on 2026-12-29: exit 0,
  43 modules, 24 files read from `dist/client`, and "No bindings found".
- Authenticate with `wrangler login`, or a `CLOUDFLARE_API_TOKEN` created from the "Edit Cloudflare
  Workers" template plus `CLOUDFLARE_ACCOUNT_ID` for that manual command. Do not put a Workers token
  into the repository.
- Deploy the Worker manually with:

  ```bash
  corepack pnpm@11.1.3 run build
  corepack pnpm@11.1.3 exec wrangler deploy --config dist/server/wrangler.json
  ```

  After deployment the URL is `https://mail-chemistry.<account-subdomain>.workers.dev`; a custom
  domain is optional. `wrangler tail` shows runtime logs for manual verification, and
  `wrangler rollback` reverts the Worker (including its uploaded assets) to a previous version.
  The `@vinext/cloudflare` one-command path remains an uninstalled alternative that would need its
  own dependency and license review.

## Constraints this plan keeps

- No deployment, rollback, tag, or remote resource change happens without explicit owner
  authorization; this document only records the plan.
- No secret, token, or account ID is committed. The application needs none.
- No paid plan, paid service, telemetry, or analytics is introduced.
- The deployed instance keeps the AGPL §5(d) legal notices and the §13 source link, and never
  presents a simulated result as a real delivery.
