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
import type {
  ProviderBehaviorProfile,
  ProviderConfig,
  ScenarioOutcome,
  SimulationScenario,
} from "@/lib/simulation/types";
import { SimulationConfigurationError } from "@/lib/simulation/validation";

function getScenario(id: string): SimulationScenario {
  const scenario = getSimulationScenario(id);
  if (!scenario) {
    throw new Error(`Missing test scenario: ${id}`);
  }
  return scenario;
}

function getProviders(): ProviderConfig[] {
  return createDefaultProviderConfigs();
}

describe("simulateFailover", () => {
  it("stops after a simulated primary delivery is confirmed", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-success"),
    });

    expect(result.status).toBe("simulated-delivery-confirmed");
    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.providerId).toBe("northstar");
    expect(result.attempts[0]?.deliveryState).toBe("delivery-confirmed");
    expect(result.attempts[0]?.decision).toBe("stop");
    expect(result.reason).toContain("delivery was confirmed");
  });

  it("reports acceptance separately from confirmed delivery", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-accepted"),
    });

    expect(result.status).toBe("simulated-provider-accepted");
    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.deliveryState).toBe("provider-accepted");
    expect(result.attempts[0]?.decision).toBe("stop");
    expect(result.reason).toContain("delivery was not confirmed");
  });

  it("does not label simulated acceptance as confirmed delivery", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-accepted"),
    });

    expect(result.status).not.toBe("simulated-delivery-confirmed");
    expect(result.reason).not.toMatch(/delivery was confirmed/i);
  });

  it("falls back after a definitive simulated rejection", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("fallback-success"),
    });

    expect(result.status).toBe("simulated-delivery-confirmed");
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[0]?.decision).toBe("continue");
    expect(result.attempts[0]?.deliveryState).toBe("rejected-before-acceptance");
    expect(result.attempts[1]?.providerId).toBe("beacon");
  });

  it("reports failure after every eligible provider rejects before acceptance", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("all-fail"),
    });

    expect(result.status).toBe("simulated-failure");
    expect(result.attempts).toHaveLength(3);
    expect(
      result.attempts.every((attempt) => attempt.deliveryState === "rejected-before-acceptance"),
    ).toBe(true);
  });

  it("continues after a simulated provider is unavailable", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-unavailable"),
    });

    expect(result.status).toBe("simulated-delivery-confirmed");
    expect(result.attempts[0]?.outcome).toBe("unavailable");
    expect(result.attempts[0]?.deliveryState).toBe("rejected-before-acceptance");
    expect(result.attempts[0]?.decision).toBe("continue");
    expect(result.attempts[1]?.providerId).toBe("beacon");
  });

  it("distinguishes an unavailable provider from one that rejected the message", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-unavailable"),
    });

    expect(result.attempts[0]?.outcome).toBe("unavailable");
    expect(result.attempts[0]?.failureCategory).toBe("unavailable");
  });

  it("stops safely after a simulated timeout", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-timeout"),
    });

    expect(result.status).toBe("simulated-ambiguous");
    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.deliveryState).toBe("unknown");
    expect(result.reason).toContain("duplicate delivery");
  });

  it("stops safely after an explicitly ambiguous simulated outcome", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-ambiguous"),
    });

    expect(result.status).toBe("simulated-ambiguous");
    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.outcome).toBe("ambiguous");
    expect(result.attempts[0]?.deliveryState).toBe("unknown");
  });

  it("stops without fallback when a delivery fails after acceptance", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-delivery-failed"),
    });

    expect(result.status).toBe("simulated-delivery-failed");
    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.deliveryState).toBe("delivery-failed");
    expect(result.attempts[0]?.decision).toBe("stop");
    expect(result.attempts[0]?.decisionReason).toMatch(/duplicate/i);
  });

  it("stops without fallback when the fallback provider only accepts the message", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("fallback-accepted"),
    });

    expect(result.status).toBe("simulated-provider-accepted");
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[0]?.decision).toBe("continue");
    expect(result.attempts[1]?.deliveryState).toBe("provider-accepted");
    expect(result.attempts[1]?.decision).toBe("stop");
  });

  it("skips disabled providers without recording an attempt", () => {
    const providers = getProviders().map((provider) =>
      provider.id === "northstar" ? { ...provider, enabled: false } : provider,
    );

    const result = simulateFailover({
      providers,
      scenario: getScenario("primary-success"),
    });

    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.providerId).toBe("beacon");
    expect(result.attempts.some((attempt) => attempt.providerId === "northstar")).toBe(false);
  });

  it("attempts providers in ascending priority order", () => {
    const providers = getProviders().map((provider) => {
      if (provider.id === "northstar") {
        return { ...provider, priority: 2 };
      }
      if (provider.id === "beacon") {
        return { ...provider, priority: 1 };
      }
      return { ...provider, priority: 3 };
    });

    const result = simulateFailover({
      providers,
      scenario: getScenario("fallback-success"),
    });

    expect(result.attempts.map((attempt) => attempt.providerId)).toEqual(["beacon", "northstar"]);
  });

  it("produces identical results for identical inputs", () => {
    const request = {
      providers: getProviders(),
      scenario: getScenario("fallback-success"),
    };

    expect(simulateFailover(request)).toEqual(simulateFailover(request));
  });

  it("produces identical results for the same input and seed", () => {
    const request = {
      providers: getProviders(),
      scenario: getScenario("primary-flaky"),
      seed: 4,
    };

    expect(simulateFailover(request)).toEqual(simulateFailover(request));
  });

  it("reproduces a different seeded outcome when the seed changes", () => {
    const request = {
      providers: getProviders(),
      scenario: getScenario("primary-flaky"),
    };

    const rejectedRun = simulateFailover({ ...request, seed: 1 });
    const timedOutRun = simulateFailover({ ...request, seed: 4 });

    expect(rejectedRun.attempts[0]?.outcome).toBe("rejected");
    expect(rejectedRun.status).toBe("simulated-delivery-confirmed");
    expect(timedOutRun.attempts[0]?.outcome).toBe("timeout");
    expect(timedOutRun.status).toBe("simulated-ambiguous");
  });

  it("records the seed and the versions used by the run", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-success"),
      seed: 77,
    });

    expect(result.seed).toBe(77);
    expect(result.engineVersion).toBe(SIMULATION_ENGINE_VERSION);
    expect(result.scenarioVersion).toBe("1.0.0");
  });

  it("returns a safe no-provider result when every provider is disabled", () => {
    const providers = getProviders().map((provider) => ({ ...provider, enabled: false }));

    const result = simulateFailover({
      providers,
      scenario: getScenario("primary-success"),
    });

    expect(result.status).toBe("no-eligible-providers");
    expect(result.attempts).toHaveLength(0);
  });

  it("honors a policy that stops after the first attempt", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("fallback-success"),
      policy: "stop-after-first-attempt",
    });

    expect(result.status).toBe("simulated-failure");
    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.decisionReason).toContain("only one attempt");
  });

  it("explains that the last eligible provider failed before acceptance", () => {
    const providers = getProviders().filter((provider) => provider.id !== "cobalt");

    const result = simulateFailover({
      providers,
      scenario: getScenario("all-fail"),
    });

    expect(result.status).toBe("simulated-failure");
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[1]?.decisionReason).toContain("last eligible provider");
    expect(result.reason).toContain("Every eligible provider");
  });
});

describe("provider behavior scenarios", () => {
  it("resolves the outcome from the provider behavior profile", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("provider-behavior"),
      seed: 1,
    });

    expect(result.status).toBe("simulated-delivery-confirmed");
    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.latencyMs).toBe(153);
    expect(result.totalLatencyMs).toBe(153);
  });

  it("records that the outcome came from the provider behavior", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("provider-behavior"),
      seed: 1,
    });

    const completed = result.events.find((event) => event.type === "attempt-completed");
    expect(completed?.type).toBe("attempt-completed");
    expect(completed?.outcomeSource).toBe("provider-behavior");
  });

  it("stops the route when the provider behavior leaves acceptance unknown", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("provider-behavior"),
      seed: 7,
    });

    expect(result.status).toBe("simulated-ambiguous");
    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.deliveryState).toBe("unknown");
    expect(result.attempts[0]?.decision).toBe("stop");
  });

  it("falls back safely after a definitive failure produced by the provider behavior", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("provider-behavior"),
      seed: 37,
    });

    expect(result.status).toBe("simulated-delivery-confirmed");
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[0]?.failureCategory).toBe("unavailable");
    expect(result.attempts[0]?.decision).toBe("continue");
    expect(result.attempts[1]?.providerId).toBe("beacon");
    expect(result.totalLatencyMs).toBe(165);
  });

  it("reports the total simulated latency of a run", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("provider-behavior"),
      seed: 79,
    });

    expect(result.attempts).toHaveLength(3);
    expect(result.status).toBe("simulated-delivery-confirmed");
    expect(result.totalLatencyMs).toBe(261);
  });

  it("stops the route when the fallback provider behavior is ambiguous", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("provider-behavior"),
      seed: 75,
    });

    expect(result.status).toBe("simulated-ambiguous");
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[0]?.decision).toBe("continue");
    expect(result.attempts[1]?.deliveryState).toBe("unknown");
    expect(result.attempts[1]?.decision).toBe("stop");
  });

  it("reproduces the same provider behavior run for the same seed", () => {
    const request = {
      providers: getProviders(),
      scenario: getScenario("provider-behavior"),
      seed: 75,
    };

    expect(simulateFailover(request)).toEqual(simulateFailover(request));
  });

  it("mixes a behavior-resolved primary with pinned fallback providers", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("provider-behavior-fallback"),
      seed: 75,
    });

    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[0]?.latencyMs).toBe(83);
    expect(result.attempts[1]?.latencyMs).toBeNull();
    expect(result.status).toBe("simulated-delivery-confirmed");
  });

  it("rejects the request when the provider quota is exhausted", () => {
    const providers = getProviders().map((provider) =>
      provider.id === "northstar"
        ? { ...provider, behavior: { ...provider.behavior!, quota: { limit: 0 } } }
        : provider,
    );

    const result = simulateFailover({
      providers,
      scenario: getScenario("provider-behavior"),
      seed: 1,
    });

    expect(result.attempts[0]?.failureCategory).toBe("quota-exhausted");
    expect(result.attempts[0]?.deliveryState).toBe("rejected-before-acceptance");
    expect(result.attempts[0]?.decision).toBe("continue");
  });
});

describe("simulation configuration validation", () => {
  it("rejects duplicate provider ids", () => {
    const providers = getProviders();
    const duplicate = providers[0];
    if (!duplicate) {
      throw new Error("Missing test provider");
    }

    expect(() =>
      simulateFailover({
        providers: [duplicate, { ...duplicate, priority: 2 }],
        scenario: getScenario("primary-success"),
      }),
    ).toThrowError(SimulationConfigurationError);
  });

  it("rejects duplicate priorities", () => {
    const providers = getProviders().map((provider) =>
      provider.id === "beacon" ? { ...provider, priority: 1 } : provider,
    );

    expect(() => simulateFailover({ providers, scenario: getScenario("primary-success") })).toThrow(
      /Priority 1 is duplicated/,
    );
  });

  it("rejects invalid priorities", () => {
    const providers = getProviders().map((provider) =>
      provider.id === "beacon" ? { ...provider, priority: 0 } : provider,
    );

    expect(() => simulateFailover({ providers, scenario: getScenario("primary-success") })).toThrow(
      /integer priority/,
    );
  });

  it("rejects a scenario with too few outcomes", () => {
    const providers = getProviders();
    const scenario = getScenario("primary-success");

    expect(() =>
      simulateFailover({
        providers,
        scenario: { ...scenario, outcomes: scenario.outcomes.slice(0, 2) },
      }),
    ).toThrow(/does not define enough outcomes/);
  });

  it("rejects incompatible outcome and failure categories", () => {
    const scenario = getScenario("primary-success");

    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: {
          ...scenario,
          outcomes: [{ outcome: "delivered", failureCategory: "network", message: "Invalid." }],
        },
      }),
    ).toThrow(/incompatible failure category/);
  });

  it("rejects a delivery failure that claims no failure category", () => {
    const scenario = getScenario("primary-success");

    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: {
          ...scenario,
          outcomes: [{ outcome: "delivery-failed", failureCategory: "none", message: "Invalid." }],
        },
      }),
    ).toThrow(/incompatible failure category/);
  });

  it("rejects an outcome that is not part of the lifecycle", () => {
    const scenario = getScenario("primary-success");
    const inventedOutcome = { outcome: "invented", failureCategory: "none", message: "Invalid." };

    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: {
          ...scenario,
          outcomes: [inventedOutcome as unknown as ScenarioOutcome],
        },
      }),
    ).toThrow(/incompatible failure category/);
  });

  it("rejects a scenario with an empty id", () => {
    const scenario = getScenario("primary-success");

    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: { ...scenario, id: "  " },
      }),
    ).toThrow(/Scenario id must not be empty/);
  });

  it("rejects a scenario with no outcomes", () => {
    const scenario = getScenario("primary-success");

    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: { ...scenario, outcomes: [] },
      }),
    ).toThrow(/at least one outcome/);
  });

  it("rejects an outcome without an explanation", () => {
    const scenario = getScenario("primary-success");

    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: {
          ...scenario,
          outcomes: [{ outcome: "delivered", failureCategory: "none", message: "  " }],
        },
      }),
    ).toThrow(/must include an explanation/);
  });

  it("rejects a provider without the simulated send capability", () => {
    const providers = getProviders().map((provider) =>
      provider.id === "northstar"
        ? { ...provider, capabilities: ["delivery-status"] as ProviderConfig["capabilities"] }
        : provider,
    );

    expect(() => simulateFailover({ providers, scenario: getScenario("primary-success") })).toThrow(
      /simulated send capability/,
    );
  });

  it("rejects a seed outside the supported range", () => {
    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: getScenario("primary-success"),
        seed: -1,
      }),
    ).toThrow(/Simulation seed must be an integer/);
  });

  it("rejects a request that supplies both a seed and a random source", () => {
    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: getScenario("primary-success"),
        seed: 3,
        randomSource: createSeededRandomSource(3),
      }),
    ).toThrow(/either a simulation seed or a random source/);
  });

  it("rejects a scenario without a version", () => {
    const scenario = getScenario("primary-success");

    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: { ...scenario, version: " " },
      }),
    ).toThrow(/Scenario version must not be empty/);
  });

  it("rejects an alternative outcome without a positive weight", () => {
    const scenario = getScenario("primary-flaky");

    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: {
          ...scenario,
          outcomes: [
            {
              ...scenario.outcomes[0]!,
              alternatives: [
                {
                  outcome: "timeout",
                  failureCategory: "timeout",
                  message: "Simulated timeout.",
                  weight: 0,
                },
              ],
            },
            ...scenario.outcomes.slice(1),
          ],
        },
      }),
    ).toThrow(/must have a positive weight/);
  });

  it("rejects an alternative outcome with an incompatible failure category", () => {
    const scenario = getScenario("primary-flaky");

    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: {
          ...scenario,
          outcomes: [
            {
              ...scenario.outcomes[0]!,
              alternatives: [
                {
                  outcome: "timeout",
                  failureCategory: "network",
                  message: "Invalid.",
                  weight: 1,
                },
              ],
            },
            ...scenario.outcomes.slice(1),
          ],
        },
      }),
    ).toThrow(/incompatible failure category/);
  });
});

describe("provider behavior validation", () => {
  function withBehavior(behavior: Partial<ProviderBehaviorProfile>): ProviderConfig[] {
    return getProviders().map((provider) => {
      const profile = provider.behavior;
      if (!profile) {
        throw new Error("Missing test behavior profile");
      }
      return { ...provider, behavior: { ...profile, ...behavior } };
    });
  }

  it("rejects a behavior scenario when a provider has no behavior profile", () => {
    const providers = getProviders().map((provider) => {
      const { behavior: _behavior, ...withoutBehavior } = provider;
      return withoutBehavior as ProviderConfig;
    });

    expect(() =>
      simulateFailover({ providers, scenario: getScenario("provider-behavior"), seed: 1 }),
    ).toThrow(/needs a behavior profile/);
  });

  it("rejects an availability outside the supported range", () => {
    expect(() =>
      simulateFailover({
        providers: withBehavior({ availability: 1.5 }),
        scenario: getScenario("provider-behavior"),
        seed: 1,
      }),
    ).toThrow(/availability from 0 to 1/);
  });

  it("rejects a reliability outside the supported range", () => {
    expect(() =>
      simulateFailover({
        providers: withBehavior({ reliability: -0.1 }),
        scenario: getScenario("provider-behavior"),
        seed: 1,
      }),
    ).toThrow(/reliability from 0 to 1/);
  });

  it("rejects a failure mix without a failure category", () => {
    expect(() =>
      simulateFailover({
        providers: withBehavior({ errorMix: [] }),
        scenario: getScenario("provider-behavior"),
        seed: 1,
      }),
    ).toThrow(/at least one failure category/);
  });

  it("rejects a failure mix that contains a confirmed delivery", () => {
    expect(() =>
      simulateFailover({
        providers: withBehavior({ errorMix: [{ category: "none", weight: 1 }] }),
        scenario: getScenario("provider-behavior"),
        seed: 1,
      }),
    ).toThrow(/category the failure mix cannot contain/);
  });

  it("rejects a failure mix weight that is not positive", () => {
    expect(() =>
      simulateFailover({
        providers: withBehavior({ errorMix: [{ category: "network", weight: 0 }] }),
        scenario: getScenario("provider-behavior"),
        seed: 1,
      }),
    ).toThrow(/positive weight/);
  });

  it("rejects a latency range that starts above its end", () => {
    expect(() =>
      simulateFailover({
        providers: withBehavior({ latency: { minMs: 300, maxMs: 100 } }),
        scenario: getScenario("provider-behavior"),
        seed: 1,
      }),
    ).toThrow(/minimum latency above its maximum latency/);
  });

  it("rejects a latency that is not a whole number of milliseconds", () => {
    expect(() =>
      simulateFailover({
        providers: withBehavior({ latency: { minMs: 10.5, maxMs: 100 } }),
        scenario: getScenario("provider-behavior"),
        seed: 1,
      }),
    ).toThrow(/whole milliseconds/);
  });

  it("rejects a rate limit window that is not positive", () => {
    expect(() =>
      simulateFailover({
        providers: withBehavior({ rateLimit: { limit: 10, windowMs: 0 } }),
        scenario: getScenario("provider-behavior"),
        seed: 1,
      }),
    ).toThrow(/positive number of milliseconds/);
  });

  it("rejects a negative quota", () => {
    expect(() =>
      simulateFailover({
        providers: withBehavior({ quota: { limit: -1 } }),
        scenario: getScenario("provider-behavior"),
        seed: 1,
      }),
    ).toThrow(/quota must allow zero or more messages/);
  });
});

describe("retry policy", () => {
  it("retries the same provider after a definitive failure", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("fallback-success"),
      seed: 1,
      retryPolicy: { maxRetries: 1, backoffMs: 500, jitterMs: 0 },
    });

    expect(result.attempts).toHaveLength(3);
    expect(result.attempts[0]?.providerId).toBe("northstar");
    expect(result.attempts[0]?.providerAttemptNumber).toBe(1);
    expect(result.attempts[0]?.decision).toBe("retry");
    expect(result.attempts[1]?.providerId).toBe("northstar");
    expect(result.attempts[1]?.providerAttemptNumber).toBe(2);
    expect(result.attempts[1]?.decision).toBe("continue");
    expect(result.attempts[2]?.providerId).toBe("beacon");
    expect(result.status).toBe("simulated-delivery-confirmed");
  });

  it("waits the backoff before the retry", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("fallback-success"),
      seed: 1,
      retryPolicy: { maxRetries: 1, backoffMs: 500, jitterMs: 0 },
    });

    expect(result.attempts[0]?.retryDelayMs).toBeNull();
    expect(result.attempts[1]?.retryDelayMs).toBe(500);
  });

  it("adds the jitter to the backoff from the seeded source", () => {
    const request = {
      providers: getProviders(),
      scenario: getScenario("fallback-success"),
      seed: 3,
      retryPolicy: { maxRetries: 1, backoffMs: 100, jitterMs: 50 },
    };

    const result = simulateFailover(request);
    const delay = result.attempts[1]?.retryDelayMs ?? 0;

    expect(delay).toBeGreaterThanOrEqual(100);
    expect(delay).toBeLessThanOrEqual(150);
    expect(simulateFailover(request)).toEqual(result);
  });

  it("stops after the retry limit and explains it", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("all-fail"),
      seed: 1,
      retryPolicy: { maxRetries: 1, backoffMs: 0, jitterMs: 0 },
    });

    expect(result.attempts).toHaveLength(6);
    expect(result.attempts[1]?.decisionReason).toContain("retry limit of 1");
    expect(result.status).toBe("simulated-failure");
  });

  it("does not retry an ambiguous outcome by default", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-timeout"),
      seed: 1,
      retryPolicy: { maxRetries: 2, backoffMs: 500, jitterMs: 0 },
    });

    expect(result.attempts).toHaveLength(1);
    expect(result.status).toBe("simulated-ambiguous");
    expect(result.attempts[0]?.decisionReason).toContain(
      "does not allow an idempotency-protected retry",
    );
  });

  it("retries an ambiguous outcome when the provider supports idempotency and the policy allows it", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("provider-behavior"),
      seed: 7,
      retryPolicy: {
        maxRetries: 1,
        backoffMs: 500,
        jitterMs: 0,
        retryAmbiguousWithIdempotency: true,
      },
    });

    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[0]?.deliveryState).toBe("unknown");
    expect(result.attempts[0]?.decision).toBe("retry");
    expect(result.attempts[1]?.idempotencyProtected).toBe(true);
    expect(result.attempts[1]?.deliveryState).toBe("delivery-confirmed");
    expect(result.status).toBe("simulated-delivery-confirmed");
  });

  it("refuses an ambiguous retry when the provider has no idempotency capability", () => {
    const providers = getProviders().filter((provider) => provider.id === "cobalt");
    const scenario: SimulationScenario = {
      id: "cobalt-ambiguous",
      name: "Cobalt returns an ambiguous result",
      description: "The primary provider leaves acceptance unknown.",
      version: "1.0.0",
      outcomes: [
        {
          outcome: "ambiguous",
          failureCategory: "unknown",
          message: "Simulated provider response left acceptance unknown.",
        },
      ],
    };

    const result = simulateFailover({
      providers,
      scenario,
      seed: 1,
      retryPolicy: {
        maxRetries: 2,
        backoffMs: 500,
        jitterMs: 0,
        retryAmbiguousWithIdempotency: true,
      },
    });

    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.decision).toBe("stop");
    expect(result.attempts[0]?.decisionReason).toContain("does not support idempotency keys");
  });

  it("records the scheduled retry in the event list", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("fallback-success"),
      seed: 1,
      retryPolicy: { maxRetries: 1, backoffMs: 500, jitterMs: 0 },
    });

    const retryEvent = result.events.find((event) => event.type === "provider-retry-scheduled");
    expect(retryEvent?.type).toBe("provider-retry-scheduled");
    expect(retryEvent?.delayMs).toBe(500);
    expect(retryEvent?.providerId).toBe("northstar");
  });

  it("keeps the failover rule unchanged after the retry limit is reached", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("fallback-success"),
      seed: 1,
      retryPolicy: { maxRetries: 1, backoffMs: 0, jitterMs: 0 },
    });

    expect(result.attempts[1]?.providerId).toBe("northstar");
    expect(result.attempts[2]?.providerId).toBe("beacon");
    expect(result.attempts[2]?.deliveryState).toBe("delivery-confirmed");
  });

  it("does not retry when the failover policy allows only one attempt", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("fallback-success"),
      seed: 1,
      policy: "stop-after-first-attempt",
      retryPolicy: { maxRetries: 2, backoffMs: 0, jitterMs: 0 },
    });

    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.decisionReason).toContain("only one attempt");
  });

  it("records the resolved retry policy in the result", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-success"),
      seed: 1,
      retryPolicy: { maxRetries: 2, backoffMs: 100, jitterMs: 25 },
    });

    expect(result.retryPolicy).toEqual({
      maxRetries: 2,
      backoffMs: 100,
      jitterMs: 25,
      retryAmbiguousWithIdempotency: false,
    });
  });

  it("rejects a retry limit outside the supported range", () => {
    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: getScenario("primary-success"),
        retryPolicy: { maxRetries: 9 },
      }),
    ).toThrow(/retry limit must be an integer/);
  });

  it("rejects a backoff that is not a whole number of milliseconds", () => {
    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: getScenario("primary-success"),
        retryPolicy: { backoffMs: 12.5 },
      }),
    ).toThrow(/retry backoff must be a whole number/);
  });

  it("rejects a jitter that is not a whole number of milliseconds", () => {
    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: getScenario("primary-success"),
        retryPolicy: { jitterMs: -1 },
      }),
    ).toThrow(/retry jitter must be a whole number/);
  });
});

describe("circuit breaker", () => {
  function failingProvider(): ProviderConfig {
    return {
      id: "flaky",
      name: "Flaky Relay",
      description: "A simulated provider that always fails before acceptance.",
      enabled: true,
      priority: 1,
      capabilities: ["send"],
      behavior: {
        availability: 1,
        reliability: 0,
        errorMix: [{ category: "network", weight: 1 }],
        latency: { minMs: 10, maxMs: 10 },
      },
    };
  }

  function fallbackProvider(): ProviderConfig {
    return {
      id: "backup",
      name: "Backup Relay",
      description: "A simulated provider that confirms the delivery.",
      enabled: true,
      priority: 2,
      capabilities: ["send", "idempotency"],
    };
  }

  function circuitScenario(): SimulationScenario {
    return {
      id: "circuit-test",
      name: "The primary provider keeps failing",
      description: "The primary provider never confirms a delivery.",
      version: "1.0.0",
      outcomes: [
        { resolve: "provider-behavior" },
        {
          outcome: "delivered",
          failureCategory: "none",
          message: "Simulated delivery was confirmed.",
        },
      ],
    };
  }

  it("keeps the breaker out of a run without a policy", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-success"),
      seed: 1,
    });

    expect(result.circuitPolicy.enabled).toBe(false);
    expect(result.events.some((event) => event.type === "provider-circuit-changed")).toBe(false);
    expect(result.circuits.every((circuit) => circuit.state === "closed")).toBe(true);
  });

  it("records the resolved circuit-breaker policy in the result", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-success"),
      seed: 1,
      circuitBreakerPolicy: { failureThreshold: 2, recoveryTimeoutMs: 500, successThreshold: 1 },
    });

    expect(result.circuitPolicy).toEqual({
      enabled: true,
      failureThreshold: 2,
      recoveryTimeoutMs: 500,
      successThreshold: 1,
    });
  });

  it("stops retrying a provider once its circuit opens", () => {
    const result = simulateFailover({
      providers: [failingProvider(), fallbackProvider()],
      scenario: circuitScenario(),
      seed: 1,
      retryPolicy: { maxRetries: 3, backoffMs: 0, jitterMs: 0 },
      circuitBreakerPolicy: {
        failureThreshold: 2,
        recoveryTimeoutMs: 60_000,
        successThreshold: 1,
      },
    });

    expect(result.attempts).toHaveLength(3);
    expect(result.attempts[0]?.providerId).toBe("flaky");
    expect(result.attempts[1]?.providerId).toBe("flaky");
    expect(result.attempts[1]?.decisionReason).toContain("circuit for Flaky Relay opened");
    expect(result.attempts[2]?.providerId).toBe("backup");
    expect(result.status).toBe("simulated-delivery-confirmed");
  });

  it("reports the open circuit of the provider it stopped retrying", () => {
    const result = simulateFailover({
      providers: [failingProvider(), fallbackProvider()],
      scenario: circuitScenario(),
      seed: 1,
      retryPolicy: { maxRetries: 3, backoffMs: 0, jitterMs: 0 },
      circuitBreakerPolicy: {
        failureThreshold: 2,
        recoveryTimeoutMs: 60_000,
        successThreshold: 1,
      },
    });

    const flaky = result.circuits.find((circuit) => circuit.providerId === "flaky");
    expect(flaky?.state).toBe("open");
    expect(flaky?.consecutiveFailures).toBe(2);
  });

  it("records the circuit transition in the event list", () => {
    const result = simulateFailover({
      providers: [failingProvider(), fallbackProvider()],
      scenario: circuitScenario(),
      seed: 1,
      retryPolicy: { maxRetries: 3, backoffMs: 0, jitterMs: 0 },
      circuitBreakerPolicy: {
        failureThreshold: 2,
        recoveryTimeoutMs: 60_000,
        successThreshold: 1,
      },
    });

    const circuitEvent = result.events.find((event) => event.type === "provider-circuit-changed");
    expect(circuitEvent?.type).toBe("provider-circuit-changed");
    expect(circuitEvent?.providerId).toBe("flaky");
    expect(circuitEvent?.from).toBe("closed");
    expect(circuitEvent?.to).toBe("open");
  });

  it("sends a recovery probe once the cool-down elapsed", () => {
    const result = simulateFailover({
      providers: [failingProvider(), fallbackProvider()],
      scenario: circuitScenario(),
      seed: 1,
      retryPolicy: { maxRetries: 3, backoffMs: 0, jitterMs: 0 },
      circuitBreakerPolicy: {
        failureThreshold: 2,
        recoveryTimeoutMs: 0,
        successThreshold: 1,
      },
    });

    expect(result.attempts[2]?.providerId).toBe("flaky");
    expect(result.attempts[2]?.circuitState).toBe("half-open");
    expect(result.attempts[2]?.decisionReason).toContain("recovery probe failed");
  });

  it("reopens the circuit when the recovery probe fails", () => {
    const result = simulateFailover({
      providers: [failingProvider(), fallbackProvider()],
      scenario: circuitScenario(),
      seed: 1,
      retryPolicy: { maxRetries: 3, backoffMs: 0, jitterMs: 0 },
      circuitBreakerPolicy: {
        failureThreshold: 2,
        recoveryTimeoutMs: 0,
        successThreshold: 1,
      },
    });

    const transitions = result.events
      .filter((event) => event.type === "provider-circuit-changed")
      .map((event) => `${event.from}-${event.to}`);

    expect(transitions).toContain("closed-open");
    expect(transitions).toContain("open-half-open");
    expect(transitions).toContain("half-open-open");
  });

  it("closes the circuit when the recovery probe succeeds", () => {
    const providers = createDefaultProviderConfigs().slice(0, 2);
    const result = simulateFailover({
      providers,
      scenario: getScenario("provider-behavior"),
      seed: 37,
      retryPolicy: { maxRetries: 1, backoffMs: 500, jitterMs: 0 },
      circuitBreakerPolicy: {
        failureThreshold: 1,
        recoveryTimeoutMs: 100,
        successThreshold: 1,
      },
    });

    expect(result.attempts[0]?.providerId).toBe("northstar");
    expect(result.attempts[1]?.providerId).toBe("northstar");
    expect(result.attempts[1]?.circuitState).toBe("half-open");
    expect(result.attempts[1]?.deliveryState).toBe("delivery-confirmed");

    const northstar = result.circuits.find((circuit) => circuit.providerId === "northstar");
    expect(northstar?.state).toBe("closed");
  });

  it("never opens the circuit for an ambiguous outcome", () => {
    const result = simulateFailover({
      providers: getProviders(),
      scenario: getScenario("primary-timeout"),
      seed: 1,
      retryPolicy: { maxRetries: 2, backoffMs: 500, jitterMs: 0 },
      circuitBreakerPolicy: {
        failureThreshold: 1,
        recoveryTimeoutMs: 0,
        successThreshold: 1,
      },
    });

    expect(result.attempts).toHaveLength(1);
    expect(result.status).toBe("simulated-ambiguous");
    expect(result.circuits[0]?.state).toBe("closed");
    expect(result.circuits[0]?.consecutiveFailures).toBe(0);
  });

  it("rejects a failure threshold outside the supported range", () => {
    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: getScenario("primary-success"),
        circuitBreakerPolicy: { failureThreshold: 0 },
      }),
    ).toThrow(/failure threshold must be an integer/);
  });

  it("rejects a success threshold outside the supported range", () => {
    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: getScenario("primary-success"),
        circuitBreakerPolicy: { successThreshold: 99 },
      }),
    ).toThrow(/success threshold must be an integer/);
  });

  it("rejects a recovery timeout that is not a whole number of milliseconds", () => {
    expect(() =>
      simulateFailover({
        providers: getProviders(),
        scenario: getScenario("primary-success"),
        circuitBreakerPolicy: { recoveryTimeoutMs: -1 },
      }),
    ).toThrow(/recovery timeout must be a whole number/);
  });
});
