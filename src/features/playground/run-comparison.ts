// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The view model of a side-by-side run comparison.
 *
 * The comparison reads two recorded results. It never re-derives a decision and never simulates
 * anything, so every row states what the engine already decided.
 */

import { getSimulationScenario } from "@/lib/simulation/scenarios";
import { OUTCOME_LABELS, STATUS_LABELS } from "@/features/playground/run-labels";
import type { KeptRun } from "@/lib/simulation/run-history";

/** One row of the comparison table. */
export interface ComparisonRow {
  label: string;
  left: string;
  right: string;
  /** Whether the two runs differ in this row. */
  differs: boolean;
}

/** The rows that compare two kept runs. */
export function comparisonRows(left: KeptRun, right: KeptRun): ComparisonRow[] {
  return [
    row("Simulated outcome", STATUS_LABELS[left.result.status], STATUS_LABELS[right.result.status]),
    row("Scenario", scenarioName(left.result.scenarioId), scenarioName(right.result.scenarioId)),
    row("Run seed", String(left.result.seed), String(right.result.seed)),
    row("Attempts", String(left.result.attempts.length), String(right.result.attempts.length)),
    row(
      "Total simulated latency",
      `${left.result.totalLatencyMs} ms`,
      `${right.result.totalLatencyMs} ms`,
    ),
    row("Final provider", finalProvider(left), finalProvider(right)),
    row(
      "Retry limit",
      String(left.result.retryPolicy.maxRetries),
      String(right.result.retryPolicy.maxRetries),
    ),
    row(
      "Circuit breaker",
      left.result.circuitPolicy.enabled ? "Enabled" : "Disabled",
      right.result.circuitPolicy.enabled ? "Enabled" : "Disabled",
    ),
    row("Attempt sequence", attemptSequence(left), attemptSequence(right)),
  ];
}

/** The names of the rows in which the two runs differ. */
export function comparisonDifferences(rows: readonly ComparisonRow[]): string[] {
  return rows.filter((entry) => entry.differs).map((entry) => entry.label.toLowerCase());
}

function row(label: string, left: string, right: string): ComparisonRow {
  return { label, left, right, differs: left !== right };
}

function scenarioName(scenarioId: string): string {
  return getSimulationScenario(scenarioId)?.name ?? scenarioId;
}

function finalProvider(run: KeptRun): string {
  const provider = run.result.attempts.find(
    (attempt) => attempt.providerId === run.result.finalProviderId,
  );
  return provider?.providerName ?? "No provider";
}

function attemptSequence(run: KeptRun): string {
  if (run.result.attempts.length === 0) {
    return "No provider was attempted";
  }
  return run.result.attempts
    .map((attempt) => `${attempt.providerName}: ${OUTCOME_LABELS[attempt.outcome]}`)
    .join(" → ");
}
