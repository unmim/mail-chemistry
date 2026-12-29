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
import { buildProviderMap, buildTimeline } from "@/features/playground/run-visuals";
import type { ProviderConfig, SimulationResult } from "@/lib/simulation/types";

function providers(): ProviderConfig[] {
  return createDefaultProviderConfigs();
}

function run(scenarioId: string, seed = 1): SimulationResult {
  const scenario = getSimulationScenario(scenarioId);
  if (!scenario) {
    throw new Error(`Missing test scenario: ${scenarioId}`);
  }
  return simulateFailover({ providers: providers(), scenario, seed });
}

describe("buildProviderMap", () => {
  it("shows the whole route in priority order before a run", () => {
    const entries = buildProviderMap(providers(), null);

    expect(entries.map((entry) => entry.providerName)).toEqual([
      "Northstar Mail",
      "Beacon Send",
      "Cobalt Relay",
    ]);
    expect(entries.every((entry) => entry.health === "not-run")).toBe(true);
  });

  it("marks the provider that confirmed the simulated delivery", () => {
    const entries = buildProviderMap(providers(), run("primary-success"));
    const northstar = entries.find((entry) => entry.providerId === "northstar");

    expect(northstar?.health).toBe("delivered");
    expect(northstar?.statusLabel).toBe("Simulated delivery confirmed");
    expect(northstar?.tone).toBe("success");
  });

  it("marks a provider that failed definitively before acceptance", () => {
    const entries = buildProviderMap(providers(), run("fallback-success"));
    const northstar = entries.find((entry) => entry.providerId === "northstar");
    const beacon = entries.find((entry) => entry.providerId === "beacon");

    expect(northstar?.health).toBe("failed");
    expect(northstar?.tone).toBe("danger");
    expect(beacon?.health).toBe("delivered");
  });

  it("marks a provider that was never reached", () => {
    const entries = buildProviderMap(providers(), run("primary-success"));
    const beacon = entries.find((entry) => entry.providerId === "beacon");

    expect(beacon?.health).toBe("not-reached");
    expect(beacon?.statusLabel).toBe("Not reached");
  });

  it("marks a disabled provider as skipped", () => {
    const disabled = providers().map((provider) =>
      provider.id === "northstar" ? { ...provider, enabled: false } : provider,
    );
    const entries = buildProviderMap(disabled, run("primary-success"));
    const northstar = entries.find((entry) => entry.providerId === "northstar");

    expect(northstar?.health).toBe("skipped");
    expect(northstar?.statusLabel).toBe("Skipped (disabled)");
  });

  it("marks an ambiguous outcome without presenting it as a failure", () => {
    const entries = buildProviderMap(providers(), run("primary-ambiguous"));
    const northstar = entries.find((entry) => entry.providerId === "northstar");

    expect(northstar?.health).toBe("unknown");
    expect(northstar?.statusLabel).toBe("Simulated ambiguous outcome");
    expect(northstar?.tone).toBe("warning");
  });

  it("marks a provider acceptance as separate from a confirmed delivery", () => {
    const entries = buildProviderMap(providers(), run("primary-accepted"));
    const northstar = entries.find((entry) => entry.providerId === "northstar");

    expect(northstar?.health).toBe("accepted");
    expect(northstar?.statusLabel).toBe("Simulated provider accepted");
  });

  it("shows the final circuit state of a provider", () => {
    const result = simulateFailover({
      providers: providers(),
      scenario: getSimulationScenario("fallback-success")!,
      seed: 1,
      circuitBreakerPolicy: { failureThreshold: 1, recoveryTimeoutMs: 0, successThreshold: 1 },
    });
    const entries = buildProviderMap(providers(), result);
    const northstar = entries.find((entry) => entry.providerId === "northstar");

    expect(northstar?.circuitLabel).toBe("Circuit Open.");
  });

  it("counts the attempts of a provider", () => {
    const result = simulateFailover({
      providers: providers(),
      scenario: getSimulationScenario("fallback-success")!,
      seed: 1,
      retryPolicy: { maxRetries: 2, backoffMs: 0, jitterMs: 0 },
    });
    const entries = buildProviderMap(providers(), result);
    const northstar = entries.find((entry) => entry.providerId === "northstar");

    expect(northstar?.attemptCount).toBe(3);
  });
});

describe("buildTimeline", () => {
  it("returns no entries before a run", () => {
    expect(buildTimeline(null)).toEqual([]);
  });

  it("starts the timeline with the run and ends it with the outcome", () => {
    const entries = buildTimeline(run("primary-success"));

    expect(entries[0]?.label).toBe("Run started");
    expect(entries[0]?.title).toBe("Seed 1");
    expect(entries.at(-1)?.label).toBe("Run finished");
    expect(entries.at(-1)?.title).toBe("Simulated delivery confirmed");
  });

  it("keeps the engine's own event order", () => {
    const result = run("fallback-success");
    const entries = buildTimeline(result);

    expect(entries.map((entry) => entry.sequence)).toEqual(
      result.events.map((event) => event.sequence),
    );
  });

  it("names the provider of an attempt", () => {
    const entries = buildTimeline(run("fallback-success"));
    const result = entries.find((entry) => entry.label === "Result");

    expect(result?.detail).toContain("Northstar Mail");
  });

  it("shows the decision that ended the route", () => {
    const entries = buildTimeline(run("primary-ambiguous"));
    const decision = entries.find((entry) => entry.label === "Decision");

    expect(decision?.title).toBe("The route stopped");
    expect(decision?.tone).toBe("warning");
  });

  it("shows a skipped provider", () => {
    const disabled = providers().map((provider) =>
      provider.id === "northstar" ? { ...provider, enabled: false } : provider,
    );
    const scenario = getSimulationScenario("primary-success");
    if (!scenario) {
      throw new Error("Missing test scenario");
    }
    const result = simulateFailover({ providers: disabled, scenario, seed: 1 });
    const entries = buildTimeline(result);

    expect(entries.some((entry) => entry.label === "Skipped")).toBe(true);
  });

  it("shows a circuit transition", () => {
    const scenario = getSimulationScenario("fallback-success");
    if (!scenario) {
      throw new Error("Missing test scenario");
    }
    const result = simulateFailover({
      providers: providers(),
      scenario,
      seed: 1,
      circuitBreakerPolicy: { failureThreshold: 1, recoveryTimeoutMs: 0, successThreshold: 1 },
    });
    const entries = buildTimeline(result);
    const circuit = entries.find((entry) => entry.label === "Circuit");

    expect(circuit?.title).toContain("Northstar Mail");
    expect(circuit?.title).toContain("Open");
  });

  it("shows a scheduled retry", () => {
    const scenario = getSimulationScenario("fallback-success");
    if (!scenario) {
      throw new Error("Missing test scenario");
    }
    const result = simulateFailover({
      providers: providers(),
      scenario,
      seed: 1,
      retryPolicy: { maxRetries: 1, backoffMs: 250, jitterMs: 0 },
    });
    const entries = buildTimeline(result);
    const retry = entries.find((entry) => entry.label === "Retry");

    expect(retry?.detail).toContain("250 ms simulated backoff");
  });
});
