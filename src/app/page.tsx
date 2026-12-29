// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import type { Metadata } from "next";
import { getLegalNotice } from "@/lib/licensing/agpl";
import { Playground } from "@/features/playground/Playground";

export const metadata: Metadata = {
  title: "Mail-Chemistry",
};

export default function HomePage() {
  const legalNotice = getLegalNotice();

  return (
    <main className="site-shell">
      <header className="hero">
        <div className="hero-copy">
          <p className="brand">
            <span>Mail-Chemistry</span>
            <span className="brand-lab">The email troubleshooting game</span>
          </p>
          <h1>Troubleshoot email delivery, one mission at a time.</h1>
          <p className="hero-summary">
            Play short simulated incidents: read the route, make the call, and see exactly when
            failover is safe. Every result is a simulation — nothing is sent to a real provider.
          </p>
        </div>
        <div className="simulation-notice" role="note" aria-label="Simulation safety notice">
          <span className="notice-icon" aria-hidden="true">
            ◇
          </span>
          <div>
            <strong>Simulation only</strong>
            <p>No accounts, credentials, network calls, or real email delivery.</p>
          </div>
        </div>
      </header>

      <Playground />

      <footer className="site-footer">
        <p>
          Mail-Chemistry is an independent project. Results describe a simulation, not actual
          provider delivery.
        </p>

        {/* AGPL section 5(d): an interactive interface must display Appropriate Legal Notices. */}
        <section className="legal-notice" aria-labelledby="legal-notice-heading">
          <h2 id="legal-notice-heading" className="legal-notice-heading">
            Legal notice
          </h2>
          <p>{legalNotice.copyright}</p>
          <p>
            Mail-Chemistry is free software licensed under the{" "}
            <a href={legalNotice.licenseUrl} rel="license">
              {legalNotice.licenseName}
            </a>
            . {legalNotice.conveyance}
          </p>
          <p>{legalNotice.warranty}</p>
          <p>
            <a href={legalNotice.sourceUrl}>Source code</a> is available under the same license.
          </p>
        </section>
      </footer>
    </main>
  );
}
