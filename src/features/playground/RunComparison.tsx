// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The side-by-side comparison of two kept runs.
 *
 * The table states what the engine already decided in each run. It never simulates anything and
 * never re-derives a decision.
 */

import { comparisonDifferences, comparisonRows } from "@/features/playground/run-comparison";
import type { KeptRun } from "@/lib/simulation/run-history";

interface RunComparisonProps {
  left: KeptRun;
  right: KeptRun;
}

export function RunComparison({ left, right }: RunComparisonProps) {
  const rows = comparisonRows(left, right);
  const differences = comparisonDifferences(rows);

  return (
    <section className="run-comparison" aria-labelledby="run-comparison-heading">
      <h3 id="run-comparison-heading">
        Comparing {left.name} with {right.name}
      </h3>
      <p className="field-help">
        {differences.length === 0
          ? "The two runs agree on every compared fact."
          : `The two runs differ in: ${differences.join(", ")}.`}
      </p>
      <table className="comparison-table">
        <thead>
          <tr>
            <th scope="col">Fact</th>
            <th scope="col">{left.name}</th>
            <th scope="col">{right.name}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((entry) => (
            <tr key={entry.label} className={entry.differs ? "comparison-differs" : undefined}>
              <th scope="row">{entry.label}</th>
              <td>{entry.left}</td>
              <td>{entry.right}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
