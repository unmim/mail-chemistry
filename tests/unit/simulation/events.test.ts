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
import { createSeededRandomSource } from "@/lib/simulation/random";
import { SIMULATION_ENGINE_VERSION } from "@/lib/simulation/version";
import type { SimulationScenario } from "@/lib/simulation/types";

function getScenario(id: string): SimulationScenario {
  const scenario = getSimulationScenario(id);
  if (!scenario) {
    throw new Error(`Missing test scenario: ${id}`);
  }
  return scenario;
}

describe("simulation event records", () => {
  it("starts the record with the run seed and the versions", () => {
    const result = simulateFailover({
      providers: createDefaultProviderConfigs(),
      scenario: getScenario("primary-success"),
      seed: 12,
    });

    const firstEvent = result.events[0];
    expect(firstEvent?.type).toBe("simulation-started");
    expect(firstEvent).toMatchObject({
      sequence: 1,
      seed: 12,
      engineVersion: SIMULATION_ENGINE_VERSION,
      scenarioId: "primary-success",
      scenarioVersion: "1.0.0",
      policy: "failover-after-definitive-failure",
      eligibleProviderCount: 3,
    });
  });

  it("numbers every event in order", () => {
    const result = simulateFailover({
      providers: createDefaultProviderConfigs(),
      scenario: getScenario("fallback-success"),
    });

    expect(result.events.map((event) => event.sequence)).toEqual(
      result.events.map((_, index) => index + 1),
    );
  });

  it("records why a disabled provider was not attempted", () => {
    const providers = createDefaultProviderConfigs().map((provider) =>
      provider.id === "northstar" ? { ...provider, enabled: false } : provider,
    );

    const result = simulateFailover({
      providers,
      scenario: getScenario("primary-success"),
    });

    const skippedEvent = result.events.find((event) => event.type === "provider-skipped");
    expect(skippedEvent).toMatchObject({
      providerId: "northstar",
      reason: "disabled",
    });
    expect(result.attempts.some((attempt) => attempt.providerId === "northstar")).toBe(false);
  });

  it("records the outcome and the delivery state of every attempt", () => {
    const result = simulateFailover({
      providers: createDefaultProviderConfigs(),
      scenario: getScenario("fallback-success"),
    });

    const completedEvents = result.events.filter((event) => event.type === "attempt-completed");
    expect(completedEvents).toHaveLength(2);
    expect(completedEvents[0]).toMatchObject({
      attemptNumber: 1,
      providerId: "northstar",
      outcome: "rejected",
      deliveryState: "rejected-before-acceptance",
      outcomeSource: "scenario",
      randomDraw: null,
    });
  });

  it("records the failover decision and its reason", () => {
    const result = simulateFailover({
      providers: createDefaultProviderConfigs(),
      scenario: getScenario("fallback-success"),
    });

    const decisionEvents = result.events.filter((event) => event.type === "failover-decision");
    expect(decisionEvents).toHaveLength(2);
    expect(decisionEvents[0]).toMatchObject({
      attemptNumber: 1,
      decision: "continue",
    });
    expect(decisionEvents[0]?.reason).toContain("fallback to the next provider is safe");
  });

  it("ends the record with the terminal status", () => {
    const result = simulateFailover({
      providers: createDefaultProviderConfigs(),
      scenario: getScenario("primary-timeout"),
    });

    const lastEvent = result.events.at(-1);
    expect(lastEvent?.type).toBe("simulation-completed");
    expect(lastEvent).toMatchObject({
      status: "simulated-ambiguous",
      finalProviderId: "northstar",
    });
  });

  it("records a completed run when no provider is eligible", () => {
    const providers = createDefaultProviderConfigs().map((provider) => ({
      ...provider,
      enabled: false,
    }));

    const result = simulateFailover({
      providers,
      scenario: getScenario("primary-success"),
    });

    expect(result.events.map((event) => event.type)).toEqual([
      "simulation-started",
      "provider-skipped",
      "provider-skipped",
      "provider-skipped",
      "simulation-completed",
    ]);
    expect(result.status).toBe("no-eligible-providers");
  });

  it("produces an identical record for the same input and seed", () => {
    const request = {
      providers: createDefaultProviderConfigs(),
      scenario: getScenario("primary-flaky"),
      seed: 4,
    };

    expect(simulateFailover(request).events).toEqual(simulateFailover(request).events);
  });

  it("records the random draw that chose a seeded outcome", () => {
    const result = simulateFailover({
      providers: createDefaultProviderConfigs(),
      scenario: getScenario("primary-flaky"),
      seed: 4,
    });

    const completedEvent = result.events.find((event) => event.type === "attempt-completed");
    expect(completedEvent).toMatchObject({
      outcomeSource: "seeded",
      outcome: "timeout",
    });
    expect(
      completedEvent && "randomDraw" in completedEvent ? completedEvent.randomDraw : null,
    ).toBeGreaterThanOrEqual(0);
  });

  it("uses the injected random source instead of the seed", () => {
    const result = simulateFailover({
      providers: createDefaultProviderConfigs(),
      scenario: getScenario("primary-flaky"),
      randomSource: createSeededRandomSource(4),
    });

    expect(result.seed).toBe(4);
    expect(result.attempts[0]?.outcome).toBe("timeout");
  });
});
