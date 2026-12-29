/**
 * Mail-Chemistry static-export configuration.
 *
 * The application is simulation-only and browser-local: it has no Server
 * Actions, route handlers, middleware, dynamic APIs, runtime data fetching,
 * images, or environment variables (see docs/mail-chemistry-plan.md
 * section 1.2). The only server behavior is the pre-render of the single
 * route (`/`), which is exactly what `output: "export"` does at build time.
 *
 * With this file present, `pnpm build` (vinext build) pre-renders the route
 * to `dist/client/` — index.html, 404.html, _headers, and _next/static/* —
 * for static hosting on Cloudflare Pages, which the deploy workflows upload
 * with `wrangler pages deploy`. The Worker bundle is still emitted to
 * `dist/server/`, which keeps the documented manual Workers fallback
 * deployable.
 *
 * No `basePath` is set: Cloudflare Pages serves the site at the root of its
 * `*.pages.dev` subdomain. A base path would only be needed for a project
 * site hosted under a subpath (for example GitHub Pages).
 *
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  images: {
    // Static export cannot use the default image loader. The application
    // currently uses no next/image at all (project CSS only); this keeps the
    // configuration correct if one is ever added.
    unoptimized: true,
  },
};

export default nextConfig;
