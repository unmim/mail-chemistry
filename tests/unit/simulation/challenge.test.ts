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
import { evaluateChallenge, outcomeMatches, sameOutcome } from "@/lib/simulation/challenge-outcome";
import { validateChallenge } from "@/lib/simulation/challenge-rules";
import type { Challenge, ChallengeOutcome } from "@/lib/simulation/challenge";
import { challengeRequest } from "@/lib/simulation/challenge-run";

/** A well-formed challenge the tests build on. */
function fixtureChallenge(): Challenge {
  return {
    id: "primary-outage",
    version: "1.0.0",
    title: "The primary provider is down",
    learningObjective: "A definitive failure before acceptance makes it safe to fall back.",
    premise: "Northstar Mail is down and the release announcement has to go out.",
    scenarioId: "fallback-success",
    seed: 1,
    route: [
      { providerId: "northstar", enabled: true, priority: 1 },
      { providerId: "beacon", enabled: true, priority: 2 },
      { providerId: "cobalt", enabled: true, priority: 3 },
    ],
    availableControls: ["provider-order", "provider-enablement"],
    simulationRules: [
      "The route only moves to the next provider after a definitive, non-delivering outcome.",
      "An ambiguous result stops the route.",
    ],
    expectedOutcome: {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["northstar", "beacon"],
      attemptStates: ["rejected-before-acceptance", "delivery-confirmed"],
      finalProviderId: "beacon",
      explanation:
        "Northstar Mail rejected before accepting the message, so Beacon Send could safely take it.",
    },
    acceptableOutcomes: [
      {
        status: "simulated-delivery-confirmed",
        attemptedProviderIds: ["northstar", "cobalt"],
        attemptStates: ["rejected-before-acceptance", "delivery-confirmed"],
        finalProviderId: "cobalt",
        explanation:
          "Northstar Mail rejected before accepting the message, so Cobalt Relay could safely take it.",
      },
    ],
    tradeOff: "A faster fallback costs the route a provider it trusts less.",
    score: { expectedPoints: 100, acceptablePoints: 50 },
    hints: [
      {
        title: "Look at the first attempt",
        body: "A rejection before acceptance is different from an ambiguous result.",
      },
    ],
  };
}

describe("validateChallenge", () => {
  it("accepts a well-formed challenge", () => {
    expect(validateChallenge(fixtureChallenge())).toEqual([]);
  });

  it("reports an empty learning objective", () => {
    const challenge = { ...fixtureChallenge(), learningObjective: "  " };

    expect(validateChallenge(challenge)).toContain("The challenge needs a learning objective.");
  });

  it("reports an empty premise and an empty trade-off", () => {
    const challenge = { ...fixtureChallenge(), premise: "", tradeOff: "" };
    const issues = validateChallenge(challenge);

    expect(issues).toContain("The challenge needs a premise.");
    expect(issues).toContain("The challenge needs a trade-off explanation.");
  });

  it("reports a challenge without a simulation rule", () => {
    const challenge = { ...fixtureChallenge(), simulationRules: [] };

    expect(validateChallenge(challenge)).toContain(
      "The challenge needs at least one simulation rule.",
    );
  });

  it("reports a scenario that does not exist", () => {
    const challenge = { ...fixtureChallenge(), scenarioId: "gone" };

    expect(validateChallenge(challenge)).toContain('The scenario "gone" does not exist.');
  });

  it("reports a seed outside the supported range", () => {
    const challenge = { ...fixtureChallenge(), seed: -1 };

    expect(validateChallenge(challenge).some((issue) => issue.includes("seed"))).toBe(true);
  });

  it("reports a route without a provider", () => {
    const challenge = { ...fixtureChallenge(), route: [] };

    expect(validateChallenge(challenge)).toContain(
      "The challenge needs at least one provider in its route.",
    );
  });

  it("reports a provider that does not exist", () => {
    const challenge = {
      ...fixtureChallenge(),
      route: [{ providerId: "teleport", enabled: true, priority: 1 }],
    };

    expect(validateChallenge(challenge)).toContain(
      'The route entry 1 names a provider that does not exist: "teleport".',
    );
  });

  it("reports a repeated provider", () => {
    const challenge = {
      ...fixtureChallenge(),
      route: [
        { providerId: "northstar", enabled: true, priority: 1 },
        { providerId: "northstar", enabled: true, priority: 2 },
      ],
    };

    expect(validateChallenge(challenge)).toContain(
      'The route entry 2 repeats the provider "northstar".',
    );
  });

  it("reports a repeated priority", () => {
    const challenge = {
      ...fixtureChallenge(),
      route: [
        { providerId: "northstar", enabled: true, priority: 1 },
        { providerId: "beacon", enabled: true, priority: 1 },
      ],
    };

    expect(validateChallenge(challenge)).toContain("The route entry 2 repeats the priority 1.");
  });

  it("reports an unusable behavior profile", () => {
    const challenge = {
      ...fixtureChallenge(),
      route: [
        {
          providerId: "northstar",
          enabled: true,
          priority: 1,
          behavior: {
            availability: 5,
            reliability: 0.5,
            errorMix: [{ category: "network" as const, weight: 1 }],
            latency: { minMs: 10, maxMs: 20 },
          },
        },
      ],
    };

    expect(validateChallenge(challenge).some((issue) => issue.includes("availability"))).toBe(true);
  });

  it("reports a control a challenge cannot allow", () => {
    const challenge = {
      ...fixtureChallenge(),
      availableControls: ["teleportation" as never],
    };

    expect(validateChallenge(challenge)).toContain(
      'The control "teleportation" is not a control a challenge can allow.',
    );
  });

  it("reports an outcome that attempts a provider outside the route", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      ...challenge.expectedOutcome,
      attemptedProviderIds: ["northstar", "teleport"],
    };

    expect(
      validateChallenge({ ...challenge, expectedOutcome: outcome }).some((issue) =>
        issue.includes('attempts "teleport"'),
      ),
    ).toBe(true);
  });

  it("reports an outcome without an explanation", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = { ...challenge.expectedOutcome, explanation: "" };

    expect(validateChallenge({ ...challenge, expectedOutcome: outcome })).toContain(
      "The expected outcome needs an explanation.",
    );
  });

  it("reports two outcomes that describe the same run", () => {
    const challenge = fixtureChallenge();

    expect(
      validateChallenge({
        ...challenge,
        acceptableOutcomes: [{ ...challenge.expectedOutcome }],
      }),
    ).toContain(
      "The acceptable outcome 1 describes the same run as another outcome of this challenge.",
    );
  });

  it("reports a score that does not reward the expected outcome more", () => {
    const challenge = {
      ...fixtureChallenge(),
      score: { expectedPoints: 50, acceptablePoints: 50 },
    };

    expect(validateChallenge(challenge)).toContain(
      "The score must award more points for the expected outcome than for an acceptable one.",
    );
  });

  it("reports a score without points for the expected outcome", () => {
    const challenge = { ...fixtureChallenge(), score: { expectedPoints: 0, acceptablePoints: 0 } };

    expect(validateChallenge(challenge)).toContain(
      "The score must award at least one point for the expected outcome.",
    );
  });

  it("reports a hint without a body", () => {
    const challenge = {
      ...fixtureChallenge(),
      hints: [{ title: "Look at the first attempt", body: "  " }],
    };

    expect(validateChallenge(challenge)).toContain("The hint 1 needs a body.");
  });

  it("never lets a score reward a run that lost the message", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      status: "simulated-failure",
      attemptedProviderIds: ["northstar"],
      attemptStates: ["rejected-before-acceptance"],
      finalProviderId: "northstar",
      explanation: "Every provider that was enabled refused the message.",
    };

    expect(validateChallenge({ ...challenge, expectedOutcome: outcome })).toContain(
      "The expected outcome scores a run that lost the message, so the challenge must not award points for it.",
    );
  });

  it("never lets an acceptable outcome score a delivery failure after acceptance", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      status: "simulated-delivery-failed",
      attemptedProviderIds: ["northstar"],
      attemptStates: ["delivery-failed"],
      finalProviderId: "northstar",
      explanation: "Northstar Mail accepted the message and then failed to deliver it.",
    };

    expect(validateChallenge({ ...challenge, acceptableOutcomes: [outcome] })).toContain(
      "The acceptable outcome 1 scores a run that lost the message, so the challenge must not award points for it.",
    );
  });

  it("never lets a score reward a route with no eligible provider", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      status: "no-eligible-providers",
      attemptedProviderIds: [],
      attemptStates: [],
      explanation: "No provider was enabled, so nothing was attempted.",
    };

    expect(validateChallenge({ ...challenge, expectedOutcome: outcome })).toContain(
      "The expected outcome scores a run that lost the message, so the challenge must not award points for it.",
    );
  });

  it("still scores an ambiguous stop, which may have delivered", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      status: "simulated-ambiguous",
      attemptedProviderIds: ["northstar"],
      attemptStates: ["unknown"],
      finalProviderId: "northstar",
      explanation: "The route stopped on an unknown result to avoid a duplicate delivery.",
    };

    expect(validateChallenge({ ...challenge, expectedOutcome: outcome })).toEqual([]);
  });

  it("reports a retry policy the engine would reject", () => {
    const challenge = {
      ...fixtureChallenge(),
      retryPolicy: {
        maxRetries: 99,
        backoffMs: 500,
        jitterMs: 0,
        retryAmbiguousWithIdempotency: false,
      },
    };

    expect(validateChallenge(challenge)).toContain(
      "The retry limit must be an integer from 0 to 5.",
    );
  });

  it("reports a circuit-breaker policy the engine would reject", () => {
    const challenge = {
      ...fixtureChallenge(),
      circuitBreakerPolicy: {
        enabled: true,
        failureThreshold: 99,
        recoveryTimeoutMs: 1_000,
        successThreshold: 1,
      },
    };

    expect(validateChallenge(challenge)).toContain(
      "The circuit failure threshold must be an integer from 1 to 10.",
    );
  });

  it("never lets an accepted outcome claim a confirmed delivery", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      status: "simulated-provider-accepted",
      attemptedProviderIds: ["northstar"],
      attemptStates: ["provider-accepted"],
      finalProviderId: "northstar",
      explanation: "Northstar Mail confirmed the delivery of the message.",
    };

    expect(validateChallenge({ ...challenge, expectedOutcome: outcome })).toContain(
      "The expected outcome describes an acceptance, so its explanation must not claim a confirmed delivery.",
    );
  });

  it("never lets an ambiguous outcome skip the duplicate risk", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      status: "simulated-ambiguous",
      attemptedProviderIds: ["northstar"],
      attemptStates: ["unknown"],
      finalProviderId: "northstar",
      explanation: "Northstar Mail accepted the message.",
    };

    expect(validateChallenge({ ...challenge, expectedOutcome: outcome })).toContain(
      "The expected outcome describes an ambiguous outcome, so its explanation must say that the route stopped or that the duplicate risk remains.",
    );
  });

  it("accepts an ambiguous outcome that explains the risk", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      status: "simulated-ambiguous",
      attemptedProviderIds: ["northstar"],
      attemptStates: ["unknown"],
      finalProviderId: "northstar",
      explanation:
        "The route stopped on an unknown result, so the duplicate-delivery risk remains.",
    };

    expect(validateChallenge({ ...challenge, expectedOutcome: outcome })).toEqual([]);
  });
});

describe("the attempt states of an outcome", () => {
  it("reports an outcome that names a state for every attempt", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      ...challenge.expectedOutcome,
      attemptStates: ["rejected-before-acceptance"],
    };

    expect(validateChallenge({ ...challenge, expectedOutcome: outcome })).toContain(
      "The expected outcome names a delivery state for every attempt it lists.",
    );
  });

  it("never lets a challenge score a failover after an acceptance", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["northstar", "beacon"],
      attemptStates: ["provider-accepted", "delivery-confirmed"],
      finalProviderId: "beacon",
      explanation: "Northstar Mail accepted the message and Beacon Send delivered it.",
    };

    expect(validateChallenge({ ...challenge, expectedOutcome: outcome })).toContain(
      'The expected outcome continues the route after attempt 1 reached "provider-accepted", which is not a definitive, non-delivering outcome.',
    );
  });

  it("never lets a challenge score a failover after an ambiguous result", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["northstar", "beacon"],
      attemptStates: ["unknown", "delivery-confirmed"],
      finalProviderId: "beacon",
      explanation: "Northstar Mail timed out and Beacon Send delivered the message.",
    };

    expect(validateChallenge({ ...challenge, expectedOutcome: outcome })).toContain(
      'The expected outcome continues the route after attempt 1 reached "unknown", which is not a definitive, non-delivering outcome.',
    );
  });

  it("never lets a challenge score a status the last attempt does not produce", () => {
    const challenge = fixtureChallenge();
    const outcome: ChallengeOutcome = {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["northstar"],
      attemptStates: ["rejected-before-acceptance"],
      finalProviderId: "northstar",
      explanation: "Northstar Mail rejected the message.",
    };

    expect(validateChallenge({ ...challenge, expectedOutcome: outcome })).toContain(
      'The expected outcome names the status "simulated-delivery-confirmed", which the last attempt does not produce.',
    );
  });
});

describe("sameOutcome", () => {
  it("finds two identical outcomes equal", () => {
    const outcome = fixtureChallenge().expectedOutcome;

    expect(sameOutcome(outcome, { ...outcome })).toBe(true);
  });

  it("finds an outcome with another attempt sequence different", () => {
    const outcome = fixtureChallenge().expectedOutcome;

    expect(sameOutcome(outcome, { ...outcome, attemptedProviderIds: ["northstar"] })).toBe(false);
  });

  it("finds outcomes with different statuses or final providers different", () => {
    const outcome = fixtureChallenge().expectedOutcome;

    expect(sameOutcome(outcome, { ...outcome, status: "simulated-failure" })).toBe(false);
    expect(sameOutcome(outcome, { ...outcome, finalProviderId: "cobalt" })).toBe(false);
  });

  it("finds an outcome with a shorter attempt sequence different from a longer one", () => {
    const outcome = fixtureChallenge().expectedOutcome;

    expect(sameOutcome({ ...outcome, attemptedProviderIds: ["northstar"] }, outcome)).toBe(false);
  });

  it("finds an outcome with another provider at the same attempt position different", () => {
    const outcome = fixtureChallenge().expectedOutcome;

    expect(
      sameOutcome(outcome, {
        ...outcome,
        attemptedProviderIds: ["northstar", "cobalt"],
      }),
    ).toBe(false);
  });

  it("finds an outcome with a different number of attempt states different", () => {
    const outcome = fixtureChallenge().expectedOutcome;

    expect(
      sameOutcome({ ...outcome, attemptStates: ["rejected-before-acceptance"] }, outcome),
    ).toBe(false);
  });

  it("finds an outcome with another attempt state at the same position different", () => {
    const outcome = fixtureChallenge().expectedOutcome;

    expect(
      sameOutcome(outcome, {
        ...outcome,
        attemptStates: ["rejected-before-acceptance", "unknown"],
      }),
    ).toBe(false);
  });
});

describe("outcomeMatches", () => {
  it("matches the run the challenge expects", () => {
    const challenge = fixtureChallenge();
    const request = challengeRequest(challenge);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const result = simulateFailover(request.request);

    expect(outcomeMatches(challenge.expectedOutcome, result)).toBe(true);
  });

  it("does not match a run with another status", () => {
    const challenge = fixtureChallenge();
    const request = challengeRequest(challenge);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const result = simulateFailover(request.request);

    expect(
      outcomeMatches({ ...challenge.expectedOutcome, status: "simulated-failure" }, result),
    ).toBe(false);
  });

  it("does not match a run that attempted another provider", () => {
    const challenge = fixtureChallenge();
    const request = challengeRequest(challenge);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const result = simulateFailover(request.request);

    expect(
      outcomeMatches(
        { ...challenge.expectedOutcome, attemptedProviderIds: ["northstar", "cobalt"] },
        result,
      ),
    ).toBe(false);
  });

  it("does not match an outcome whose attempted providers are longer than the run", () => {
    const challenge = fixtureChallenge();
    const request = challengeRequest(challenge);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const result = simulateFailover(request.request);

    expect(
      outcomeMatches(
        {
          ...challenge.expectedOutcome,
          attemptedProviderIds: [...challenge.expectedOutcome.attemptedProviderIds, "cobalt"],
        },
        result,
      ),
    ).toBe(false);
  });

  it("does not match a run with fewer attempts than the outcome records", () => {
    const challenge = fixtureChallenge();
    const request = challengeRequest(challenge);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const result = simulateFailover(request.request);

    expect(
      outcomeMatches(
        {
          ...challenge.expectedOutcome,
          attemptedProviderIds: [...challenge.expectedOutcome.attemptedProviderIds, "cobalt"],
          attemptStates: [...challenge.expectedOutcome.attemptStates, "delivery-confirmed"],
        },
        result,
      ),
    ).toBe(false);
  });

  it("does not match a run with fewer attempt states than the outcome records", () => {
    const challenge = fixtureChallenge();
    const request = challengeRequest(challenge);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const result = simulateFailover(request.request);

    expect(
      outcomeMatches(
        {
          ...challenge.expectedOutcome,
          attemptStates: [...challenge.expectedOutcome.attemptStates, "unknown"],
        },
        result,
      ),
    ).toBe(false);
  });

  it("does not match a run with another attempt state", () => {
    const challenge = fixtureChallenge();
    const request = challengeRequest(challenge);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const result = simulateFailover(request.request);

    expect(
      outcomeMatches(
        {
          ...challenge.expectedOutcome,
          attemptStates: ["rejected-before-acceptance", "unknown"],
        },
        result,
      ),
    ).toBe(false);
  });

  it("does not match a run that ended on another final provider", () => {
    const challenge = fixtureChallenge();
    const request = challengeRequest(challenge);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const result = simulateFailover(request.request);

    expect(
      outcomeMatches({ ...challenge.expectedOutcome, finalProviderId: "cobalt" }, result),
    ).toBe(false);
  });

  it("matches any final provider when the outcome does not name one", () => {
    const challenge = fixtureChallenge();
    const request = challengeRequest(challenge);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const result = simulateFailover(request.request);

    expect(
      outcomeMatches({ ...challenge.expectedOutcome, finalProviderId: undefined }, result),
    ).toBe(true);
  });
});

describe("evaluateChallenge", () => {
  it("awards the expected points for the expected outcome", () => {
    const challenge = fixtureChallenge();
    const request = challengeRequest(challenge);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const evaluation = evaluateChallenge(challenge, simulateFailover(request.request));

    expect(evaluation.expected).toBe(true);
    expect(evaluation.points).toBe(100);
    expect(evaluation.maxPoints).toBe(100);
    expect(evaluation.outcome?.finalProviderId).toBe("beacon");
  });

  it("awards the acceptable points for an acceptable outcome", () => {
    const challenge = fixtureChallenge();
    const scenario = getSimulationScenario("fallback-success");
    if (!scenario) {
      throw new Error("Missing test scenario");
    }

    const providers = createDefaultProviderConfigs().map((provider) =>
      provider.id === "beacon" ? { ...provider, enabled: false } : provider,
    );
    const result = simulateFailover({ providers, scenario, seed: challenge.seed });

    const evaluation = evaluateChallenge(challenge, result);

    expect(evaluation.expected).toBe(false);
    expect(evaluation.points).toBe(50);
    expect(evaluation.maxPoints).toBe(100);
    expect(evaluation.outcome?.finalProviderId).toBe("cobalt");
  });

  it("awards nothing for a run that reached no outcome", () => {
    const challenge = fixtureChallenge();
    const scenario = getSimulationScenario("fallback-success");
    if (!scenario) {
      throw new Error("Missing test scenario");
    }

    const providers = createDefaultProviderConfigs().map((provider) =>
      provider.id === "beacon" || provider.id === "cobalt"
        ? { ...provider, enabled: false }
        : provider,
    );
    const result = simulateFailover({ providers, scenario, seed: challenge.seed });

    const evaluation = evaluateChallenge(challenge, result);

    expect(evaluation.outcome).toBeNull();
    expect(evaluation.expected).toBe(false);
    expect(evaluation.points).toBe(0);
    expect(evaluation.maxPoints).toBe(100);
  });

  it("awards nothing when an acceptable outcome has no score", () => {
    const challenge = { ...fixtureChallenge(), score: undefined };
    const scenario = getSimulationScenario("fallback-success");
    if (!scenario) {
      throw new Error("Missing test scenario");
    }

    const providers = createDefaultProviderConfigs().map((provider) =>
      provider.id === "beacon" ? { ...provider, enabled: false } : provider,
    );
    const result = simulateFailover({ providers, scenario, seed: challenge.seed });

    const evaluation = evaluateChallenge(challenge, result);

    expect(evaluation.expected).toBe(false);
    expect(evaluation.points).toBe(0);
    expect(evaluation.maxPoints).toBe(0);
    expect(evaluation.outcome?.finalProviderId).toBe("cobalt");
  });

  it("awards nothing when an unmatched outcome has no score", () => {
    const challenge = { ...fixtureChallenge(), score: undefined };
    const scenario = getSimulationScenario("fallback-success");
    if (!scenario) {
      throw new Error("Missing test scenario");
    }

    const providers = createDefaultProviderConfigs().map((provider) =>
      provider.id === "beacon" || provider.id === "cobalt"
        ? { ...provider, enabled: false }
        : provider,
    );
    const result = simulateFailover({ providers, scenario, seed: challenge.seed });

    const evaluation = evaluateChallenge(challenge, result);

    expect(evaluation.outcome).toBeNull();
    expect(evaluation.expected).toBe(false);
    expect(evaluation.points).toBe(0);
    expect(evaluation.maxPoints).toBe(0);
  });

  it("awards nothing when the challenge has no score", () => {
    const challenge = { ...fixtureChallenge(), score: undefined };
    const request = challengeRequest(challenge);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const evaluation = evaluateChallenge(challenge, simulateFailover(request.request));

    expect(evaluation.expected).toBe(true);
    expect(evaluation.points).toBe(0);
    expect(evaluation.maxPoints).toBe(0);
  });
});
