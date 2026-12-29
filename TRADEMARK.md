# Trademark and visual-asset policy

Mail-Chemistry's source code is licensed under the GNU Affero General Public License v3.0 or later
(SPDX `AGPL-3.0-or-later`). Copyright licenses do not grant trademark rights. This document records
the project's policy for the **Mail-Chemistry name, logo, and visual identity**, and for third-party
visual assets.

This is a project policy, not legal advice, and it does not restrict any right the AGPL grants.

## The core separation

- **The code** is licensed under AGPL-3.0-or-later. You may use, copy, modify, and redistribute it
  under that license, including commercially.
- **The identity** — the Mail-Chemistry name, logo, wordmark, and the overall visual identity — is
  separate from the code and is not licensed by AGPL. This policy describes how it may be used.

The AGPL terms remain unchanged by this document. Nothing here narrows the permissions the license
grants, and nothing here grants permissions the license does not.

## Project name

Forks and modified versions may:

- identify the upstream project by name and describe their relationship to it, for example
  "based on Mail-Chemistry" or "a fork of Mail-Chemistry";
- use the name in a factual, non-promotional way that makes the relationship clear.

Forks and modified versions may **not**:

- use the Mail-Chemistry name as the name of their own product or distribution;
- use a modified variant of the name that is likely to confuse users about the origin of the product;
- imply official status, endorsement, sponsorship, or affiliation with the project owner;
- present themselves as an official Mail-Chemistry release, mirror, or partner service.

A practical rule: if a user could reasonably believe they are using an official Mail-Chemistry build,
the naming is too close.

## Logo and visual identity

There is no blanket permission to use the project's logo, wordmark, icons, color palette, or other
branding as the identity of a modified or competing distribution.

Permitted without asking:

- keeping the upstream branding in an unmodified redistribution, together with the AGPL notices;
- factual, non-promotional references that clearly describe the relationship, such as
  "a fork of Mail-Chemistry", in a README or an about page;
- screenshots of the unmodified interface, used to document or discuss the upstream project.

Not permitted without asking:

- shipping a modified or competing product under the project's branding;
- removing or obscuring the AGPL notices or source link while keeping the branding;
- using the branding in a way that suggests the owner approves of, sponsors, or operates the
  modified product.

If you want to use the project's branding for something outside these cases, ask the repository owner
first. Until the owner answers, do not ship it.

## Third-party visual assets

Every visual asset has its own license, and that license governs the asset even when the
surrounding code is AGPL.

- The license of each asset must be compatible with AGPL-3.0-or-later and must not restrict the
  rights AGPL grants.
- The source, version, and license of each asset must be recorded in
  [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) before the asset ships.
- Assets with attribution requirements (for example CC-BY) must carry that attribution in the
  interface or the documentation where the asset appears.
- Mail-Chemistry bundles no images, icons, fonts, audio, or video in its application build, so there
  is no third-party visual-asset license to comply with yet. The repository's documentation includes
  four first-party screenshots of this project's own interface under `docs/accessibility/`; they are
  captured review evidence, not third-party assets. The current inventory is in
  [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md#visual-assets).

## Registration

No trademark registration is planned at this stage. The policy exists to protect users from
misleading copies and to keep the source code and the project identity clearly separated.

The owner will reassess registration if the project gains meaningful commercial traction, if a
confusing or misleading clone appears, or if the project starts operating a hosted service under the
Mail-Chemistry name.

## Reporting a problem

If a distribution appears to be misleadingly presented as official, open an issue on the repository
describing what you observed and where you saw it. Include links, not personal data. Do not open a
public issue for a security vulnerability — follow the responsible disclosure process in
[`SECURITY.md`](SECURITY.md).

## Known limits of this policy

- Trademark rights are granted and enforced by law, not by this document. This policy records the
  owner's intent; it cannot create or withdraw a legal right.
- It does not stop a functionally similar project from being built with different branding. The
  AGPL §13 source-offer duty is the project's main protection against an opaque monetized clone.
- Applicable law varies by jurisdiction, and no professional legal review has been obtained. The
  owner may revisit this policy as the project grows; no deadline or future review is promised.
