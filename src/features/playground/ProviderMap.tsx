// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The visual map of the simulated route.
 *
 * The map shows the whole configured route, in priority order, and what the last run did at each
 * provider. It reads the engine's result; it never decides anything itself.
 */

import type { ProviderConfig, SimulationResult } from "@/lib/simulation/types";
import { buildProviderMap } from "@/features/playground/run-visuals";

interface ProviderMapProps {
  providers: readonly ProviderConfig[];
  result: SimulationResult | null;
}

export function ProviderMap({ providers, result }: ProviderMapProps) {
  const entries = buildProviderMap(providers, result);

  return (
    <section className="panel" aria-labelledby="route-map-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Route</p>
          <h2 id="route-map-heading">Simulated route map</h2>
        </div>
        <span className="simulation-chip">Simulation only</span>
      </div>
      <p className="panel-intro">
        The message enters the first enabled provider. It only moves on after a definitive,
        non-delivering outcome, so an ambiguous result ends the route.
      </p>

      <ol className="route-map" aria-label="Simulated provider route">
        {entries.map((entry) => (
          <li key={entry.providerId} className={`route-node tone-${entry.tone}`}>
            <div className="route-node-head">
              <span className="route-priority">Priority {entry.priority}</span>
              <h3>{entry.providerName}</h3>
            </div>
            <p className="route-status">
              <span className="health-dot" aria-hidden="true" />
              {entry.statusLabel}
            </p>
            <p className="route-detail">{entry.detail}</p>
            {entry.circuitLabel ? <p className="route-detail">{entry.circuitLabel}</p> : null}
            {entry.attemptCount > 1 ? (
              <p className="route-detail">{entry.attemptCount} simulated attempts</p>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
