// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The visual timeline of a simulated run.
 *
 * The timeline is the engine's own event list, in the engine's own order. Each entry names what
 * happened and why, so the flow of the message can be read without decoding the raw record.
 */

import type { SimulationResult } from "@/lib/simulation/types";
import { buildTimeline } from "@/features/playground/run-visuals";

interface MessageTimelineProps {
  result: SimulationResult | null;
}

export function MessageTimeline({ result }: MessageTimelineProps) {
  const entries = buildTimeline(result);

  return (
    <section className="panel" aria-labelledby="message-timeline-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Flow</p>
          <h2 id="message-timeline-heading">Simulated message flow</h2>
        </div>
        <span className="simulation-chip">Simulation only</span>
      </div>

      {entries.length === 0 ? (
        <p className="muted-message">Run the simulation to follow the message through the route.</p>
      ) : (
        <ol className="timeline" aria-label="Simulated message flow">
          {entries.map((entry) => (
            <li key={entry.sequence} className={`timeline-entry tone-${entry.tone}`}>
              <span className="timeline-marker" aria-hidden="true" />
              <div>
                <p className="timeline-label">{entry.label}</p>
                <p className="timeline-title">{entry.title}</p>
                <p className="timeline-detail">{entry.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
