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
import {
  createKeptRun,
  isValidRunName,
  MAX_RUN_NAME_LENGTH,
  replayRequest,
  runConfigurationFrom,
  sameRunOutcome,
  type KeptRun,
} from "@/lib/simulation/run-history";
import type { SimulationResult } from "@/lib/simulation/types";

function runResult(scenarioId = "fallback-success", seed = 1): SimulationResult {
  const scenario = getSimulationScenario(scenarioId);
  if (!scenario) {
    throw new Error("Missing test scenario");
  }

  return simulateFailover({
    providers: createDefaultProviderConfigs(),
    scenario,
    seed,
    retryPolicy: { maxRetries: 1, backoffMs: 500, jitterMs: 0 },
  });
}

function keptRun(name = "baseline route"): KeptRun {
  const result = runResult();
  return createKeptRun(name, runConfigurationFrom(result, createDefaultProviderConfigs()), result);
}

describe("isValidRunName", () => {
  it("accepts a name", () => {
    expect(isValidRunName("baseline route")).toBe(true);
  });

  it("accepts a name with surrounding spaces", () => {
    expect(isValidRunName("  baseline route  ")).toBe(true);
  });

  it("rejects an empty name", () => {
    expect(isValidRunName("   ")).toBe(false);
  });

  it("rejects a name that is too long", () => {
    expect(isValidRunName("x".repeat(MAX_RUN_NAME_LENGTH + 1))).toBe(false);
  });
});

describe("runConfigurationFrom", () => {
  it("takes the seed and the policies from the result", () => {
    const result = runResult();
    const configuration = runConfigurationFrom(result, createDefaultProviderConfigs());

    expect(configuration.seed).toBe(result.seed);
    expect(configuration.scenarioId).toBe(result.scenarioId);
    expect(configuration.retryPolicy).toEqual(result.retryPolicy);
    expect(configuration.circuitPolicy).toEqual(result.circuitPolicy);
  });

  it("copies the providers instead of sharing them", () => {
    const providers = createDefaultProviderConfigs();
    const configuration = runConfigurationFrom(runResult(), providers);

    expect(configuration.providers[0]).not.toBe(providers[0]);
    expect(configuration.providers[0]?.behavior).not.toBe(providers[0]?.behavior);
    expect(configuration.providers[0]?.behavior?.errorMix[0]).not.toBe(
      providers[0]?.behavior?.errorMix[0],
    );
  });
});

describe("createKeptRun", () => {
  it("keeps the name without its surrounding spaces", () => {
    expect(keptRun("  baseline route  ").name).toBe("baseline route");
  });

  it("gives the same run the same identifier", () => {
    expect(keptRun("baseline").id).toBe(keptRun("baseline").id);
  });

  it("gives a different name a different identifier", () => {
    expect(keptRun("baseline").id).not.toBe(keptRun("other").id);
  });

  it("gives a different configuration a different identifier", () => {
    const result = runResult();
    const first = createKeptRun(
      "baseline",
      runConfigurationFrom(result, createDefaultProviderConfigs()),
      result,
    );
    const changedProviders = createDefaultProviderConfigs().map((provider) =>
      provider.id === "northstar" ? { ...provider, enabled: false } : provider,
    );
    const second = createKeptRun(
      "baseline",
      runConfigurationFrom(result, changedProviders),
      result,
    );

    expect(first.id).not.toBe(second.id);
  });

  it("never depends on an ambient random value", () => {
    const result = runResult();
    const configuration = runConfigurationFrom(result, createDefaultProviderConfigs());
    const ids = new Set(
      Array.from({ length: 5 }, () => createKeptRun("baseline", configuration, result).id),
    );

    expect(ids.size).toBe(1);
  });
});

describe("replayRequest", () => {
  it("builds the request that replays a kept run", () => {
    const request = replayRequest(keptRun().configuration);

    expect(request.ok).toBe(true);
    if (!request.ok) {
      return;
    }
    expect(request.request.seed).toBe(1);
    expect(request.request.scenario.id).toBe("fallback-success");
    expect(request.request.retryPolicy?.maxRetries).toBe(1);
  });

  it("leaves the circuit breaker out when the run did not use one", () => {
    const request = replayRequest(keptRun().configuration);

    expect(request.ok).toBe(true);
    if (!request.ok) {
      return;
    }
    expect(request.request.circuitBreakerPolicy).toBeUndefined();
  });

  it("reports a scenario that is not available any more", () => {
    const run = keptRun();
    const request = replayRequest({ ...run.configuration, scenarioId: "gone" });

    expect(request.ok).toBe(false);
    if (request.ok) {
      return;
    }
    expect(request.message).toContain("gone");
  });
});

describe("sameRunOutcome", () => {
  it("finds two identical runs equal", () => {
    expect(sameRunOutcome(runResult(), runResult())).toBe(true);
  });

  it("finds a run with another seed different", () => {
    expect(
      sameRunOutcome(runResult("provider-behavior", 1), runResult("provider-behavior", 7)),
    ).toBe(false);
  });

  it("finds a run of another scenario different", () => {
    expect(sameRunOutcome(runResult("fallback-success"), runResult("primary-success"))).toBe(false);
  });
});
