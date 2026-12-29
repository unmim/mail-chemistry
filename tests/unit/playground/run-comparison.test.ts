// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { createDefaultProviderConfigs } from "@/lib/providers/catalog";
import { simulateFailover } from "@/lib/simulation/engine";
import { getSimulationScenario } from "@/lib/simulation/scenarios";
import { createKeptRun, runConfigurationFrom, type KeptRun } from "@/lib/simulation/run-history";
import { comparisonDifferences, comparisonRows } from "@/features/playground/run-comparison";

function keptRun(name: string, scenarioId: string, seed: number): KeptRun {
  const scenario = getSimulationScenario(scenarioId);
  if (!scenario) {
    throw new Error("Missing test scenario");
  }
  const providers = createDefaultProviderConfigs();
  const result = simulateFailover({ providers, scenario, seed });
  return createKeptRun(name, runConfigurationFrom(result, providers), result);
}

describe("comparisonRows", () => {
  it("states what each run decided", () => {
    const rows = comparisonRows(
      keptRun("first", "fallback-success", 1),
      keptRun("second", "fallback-success", 1),
    );

    const outcome = rows.find((row) => row.label === "Simulated outcome");
    const attempts = rows.find((row) => row.label === "Attempts");

    expect(outcome?.left).toBe("Simulated delivery confirmed");
    expect(outcome?.right).toBe("Simulated delivery confirmed");
    expect(attempts?.left).toBe("2");
  });

  it("marks the rows in which the runs differ", () => {
    const rows = comparisonRows(
      keptRun("first", "fallback-success", 1),
      keptRun("second", "primary-success", 1),
    );

    const scenario = rows.find((row) => row.label === "Scenario");
    const attempts = rows.find((row) => row.label === "Attempts");

    expect(scenario?.differs).toBe(true);
    expect(attempts?.differs).toBe(true);
  });

  it("names the attempt sequence of a run", () => {
    const rows = comparisonRows(
      keptRun("first", "fallback-success", 1),
      keptRun("second", "fallback-success", 1),
    );

    const sequence = rows.find((row) => row.label === "Attempt sequence");

    expect(sequence?.left).toContain("Northstar Mail");
    expect(sequence?.left).toContain("Beacon Send");
  });
});

describe("comparisonDifferences", () => {
  it("names nothing when the runs agree", () => {
    const rows = comparisonRows(
      keptRun("first", "fallback-success", 1),
      keptRun("second", "fallback-success", 1),
    );

    expect(comparisonDifferences(rows)).toEqual([]);
  });

  it("names the facts in which the runs differ", () => {
    const rows = comparisonRows(
      keptRun("first", "fallback-success", 1),
      keptRun("second", "primary-success", 1),
    );

    expect(comparisonDifferences(rows)).toContain("scenario");
    expect(comparisonDifferences(rows)).toContain("attempts");
  });
});
