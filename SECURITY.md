# Security policy and responsible disclosure

Mail-Chemistry is a local-first, simulation-only browser application. It has no account system, no
backend, no server-side secret, and no real email delivery. Security reports are still welcome for
the application, its storage and import boundaries, and the repository's build or configuration.

## Supported versions and builds

Mail-Chemistry has not published a tagged release yet. The public `main` branch and builds made from
it are in scope. Once releases or hosted deployments exist, this section will name the versions and
builds that receive security fixes.

## Scope

In scope:

- the simulation interface and client-side logic in `src/`;
- browser storage validation, scenario import/export, document parsing, and the client-side local
  data boundary (no service worker, backend, or runtime network request);
- the repository's build, dependency-inventory, licensing, CI, and publishing configuration.

Out of scope:

- vulnerabilities in third-party dependencies; report those to the upstream package or its
  maintainers;
- findings that require a modified fork or an unofficial deployment;
- social engineering, physical access, or reports that only describe a theoretical weakness without
  a concrete impact on Mail-Chemistry.

The fictional providers never send or receive real email, and the application makes no runtime
network requests. A report that assumes real message delivery or a hosted account is not a
Mail-Chemistry vulnerability.

## Reporting a vulnerability

**Do not open a public GitHub issue, pull request, discussion, or social-media post for a
vulnerability.** Do not include credentials, real recipient data, message content, provider payloads,
or other sensitive details in public channels.

1. **Preferred channel — GitHub private vulnerability reporting.** If the repository's **Security**
   tab offers **Report a vulnerability**, use that private form for
   [`unmim/mail-chemistry`](https://github.com/unmim/mail-chemistry/security). The form creates a
   private advisory visible only to the reporter and the repository owner.
2. **If that private form is not available**, do not post the details publicly. Contact the
   repository owner through the owner's GitHub profile and ask for a private channel. The owner must
   enable GitHub private vulnerability reporting (or publish another genuine private channel) and
   update this document before the project relies on it.

**Verification status (2026-12-28):** the repository owner has not yet verified that GitHub private
vulnerability reporting is enabled for `unmim/mail-chemistry`. Creating this file does not enable
that feature and does not by itself provide a working private channel. This remains an owner action
before broad public announcement.

Please include the affected version or build, the steps to reproduce, the observed impact, and any
suggested mitigation. Do not include live credentials or real third-party data.

## Coordinated disclosure

Please keep vulnerability details private until the report has been acknowledged, a fix or
mitigation has been prepared, and a disclosure date has been agreed with the owner. Do not publish
proof-of-concept details or exploit code before that coordination. The project has no bug bounty
program and does not promise a fixed response time or payment.
