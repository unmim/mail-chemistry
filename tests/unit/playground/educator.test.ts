// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  EDUCATOR_GUIDES,
  getEducatorGuide,
  validateEducatorGuides,
  type EducatorGuide,
} from "@/features/playground/educator";
import {
  buildScenarioReference,
  formatCircuitBreakerPolicy,
  formatRetryPolicy,
  formatScenarioControls,
} from "@/features/playground/scenario-reference";
import { INCIDENT_CHALLENGES, getIncidentChallenge } from "@/lib/simulation/challenges";
import { challengeReplayKey } from "@/lib/simulation/challenge-run";
import { getSimulationScenario } from "@/lib/simulation/scenarios";
import type { Challenge } from "@/lib/simulation/challenge";

/** The educator guides, read through the published shape. */
const guides: readonly EducatorGuide[] = EDUCATOR_GUIDES;

/** Reads the reference of an authored challenge, failing loudly when it is missing. */
function referenceOf(challengeId: string) {
  const challenge = getIncidentChallenge(challengeId);
  if (!challenge) {
    throw new Error(`The challenge ${challengeId} does not exist.`);
  }
  const built = buildScenarioReference(challenge);
  if (!built.ok) {
    throw new Error(built.message);
  }
  return built.reference;
}

describe("the educator guides", () => {
  it("passes their own authoring checks", () => {
    expect(validateEducatorGuides()).toEqual([]);
  });

  it("gives every authored challenge a guide and names only real challenges", () => {
    for (const challenge of INCIDENT_CHALLENGES) {
      expect(getEducatorGuide(challenge.id)).toBeDefined();
    }
    for (const guide of guides) {
      expect(getIncidentChallenge(guide.challengeId)).toBeDefined();
    }
  });

  it("gives every guide at least two discussion prompts with unique identifiers", () => {
    const ids = guides.flatMap((guide) => guide.prompts.map((prompt) => prompt.id));

    expect(new Set(ids).size).toBe(ids.length);
    for (const guide of guides) {
      expect(guide.prompts.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("phrases every prompt as a question and says what to listen for", () => {
    for (const guide of guides) {
      for (const prompt of guide.prompts) {
        expect(prompt.question.trim().endsWith("?")).toBe(true);
        expect(prompt.listeningFor.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("reads a known guide and reports an unknown challenge instead of substituting one", () => {
    expect(getEducatorGuide("primary-timeout")?.challengeId).toBe("primary-timeout");
    expect(getEducatorGuide("no-such-challenge")).toBeUndefined();
  });
});

describe("the scenario references", () => {
  it("derives the scenario, seed, version, and replay key from the challenge", () => {
    for (const challenge of INCIDENT_CHALLENGES) {
      const reference = referenceOf(challenge.id);
      const scenario = getSimulationScenario(challenge.scenarioId);

      expect(reference.scenarioId).toBe(challenge.scenarioId);
      expect(reference.scenarioTitle).toBe(scenario?.name);
      expect(reference.seed).toBe(challenge.seed);
      expect(reference.challengeVersion).toBe(challenge.version);
      expect(reference.replayKey).toBe(challengeReplayKey(challenge));
    }
  });

  it("lists the starting route as catalog provider names in priority order", () => {
    const reference = referenceOf("primary-throttle");

    expect(reference.route).toEqual([
      { priority: 1, providerName: "Northstar Mail", enabled: true, behaviorPinned: true },
      { priority: 2, providerName: "Beacon Send", enabled: true, behaviorPinned: true },
      { priority: 3, providerName: "Cobalt Relay", enabled: true, behaviorPinned: true },
    ]);
  });

  it("names the expected outcome with the interface's simulated labels", () => {
    const outage = referenceOf("primary-outage");
    const timeout = referenceOf("primary-timeout");

    expect(outage.expectedStatusLabel).toBe("Simulated delivery confirmed");
    expect(outage.expectedAttempts).toEqual([
      { providerName: "Northstar Mail", stateLabel: "Rejected before acceptance" },
      { providerName: "Beacon Send", stateLabel: "Delivery confirmed" },
    ]);
    expect(timeout.expectedStatusLabel).toBe("Simulated ambiguous outcome");
    expect(timeout.expectedAttempts).toEqual([
      { providerName: "Northstar Mail", stateLabel: "Outcome unknown" },
    ]);
  });

  it("reads the pinned policies and the default policies of each challenge", () => {
    const outage = referenceOf("primary-outage");
    const throttle = referenceOf("primary-throttle");

    expect(outage.retryPolicy.maxRetries).toBe(0);
    expect(outage.circuitBreakerPolicy.enabled).toBe(false);
    expect(throttle.retryPolicy.maxRetries).toBe(0);
    expect(throttle.circuitBreakerPolicy).toEqual({
      enabled: true,
      failureThreshold: 2,
      recoveryTimeoutMs: 3_600_000,
      successThreshold: 1,
    });
  });

  it("lists the controls the challenge allows", () => {
    expect(referenceOf("primary-outage").controls).toEqual([
      "provider-order",
      "provider-enablement",
    ]);
    expect(referenceOf("primary-throttle").controls).toEqual([
      "provider-order",
      "provider-enablement",
      "retry-policy",
    ]);
  });

  it("follows a changed challenge instead of keeping a stale copy", () => {
    const original = getIncidentChallenge("primary-outage");
    if (!original) {
      throw new Error("The primary-outage challenge is missing.");
    }
    const changed: Challenge = { ...original, seed: 7, version: "2.0.0" };
    const built = buildScenarioReference(changed);

    expect(built.ok).toBe(true);
    if (!built.ok) {
      return;
    }
    expect(built.reference.seed).toBe(7);
    expect(built.reference.challengeVersion).toBe("2.0.0");
    expect(built.reference.replayKey).toBe(challengeReplayKey(changed));
    expect(built.reference.replayKey).not.toBe(challengeReplayKey(original));
  });

  it("reports an unknown scenario instead of inventing a reference", () => {
    const original = getIncidentChallenge("primary-outage");
    if (!original) {
      throw new Error("The primary-outage challenge is missing.");
    }
    const built = buildScenarioReference({ ...original, scenarioId: "gone-scenario" });

    expect(built.ok).toBe(false);
  });

  it("reports a route or outcome naming an unknown provider", () => {
    const original = getIncidentChallenge("primary-outage");
    if (!original) {
      throw new Error("The primary-outage challenge is missing.");
    }
    const badRoute = buildScenarioReference({
      ...original,
      route: [{ providerId: "nobody", enabled: true, priority: 1 }],
    });
    const badOutcome = buildScenarioReference({
      ...original,
      expectedOutcome: {
        ...original.expectedOutcome,
        attemptedProviderIds: ["nobody"],
        attemptStates: ["unknown"],
      },
    });

    expect(badRoute.ok).toBe(false);
    expect(badOutcome.ok).toBe(false);
  });
});

describe("the reference wording", () => {
  it("describes retries, the breaker, and the controls in plain words", () => {
    expect(
      formatRetryPolicy({
        maxRetries: 2,
        backoffMs: 250,
        jitterMs: 50,
        retryAmbiguousWithIdempotency: true,
      }),
    ).toBe(
      "Up to 2 retries (250 ms backoff, 50 ms jitter); ambiguous outcomes are retried only when the provider supports idempotency.",
    );
    expect(
      formatCircuitBreakerPolicy({
        enabled: true,
        failureThreshold: 2,
        recoveryTimeoutMs: 3_600_000,
        successThreshold: 1,
      }),
    ).toBe(
      "Opens after 2 consecutive definitive failures, waits 3600000 ms before a single recovery probe, and closes after 1 successful probe.",
    );
    expect(
      formatCircuitBreakerPolicy({
        enabled: false,
        failureThreshold: 3,
        recoveryTimeoutMs: 30_000,
        successThreshold: 1,
      }),
    ).toBe("Off; the challenge runs without a circuit breaker.");
    expect(formatScenarioControls([])).toBe("None; the challenge fixes the whole configuration.");
    expect(formatScenarioControls(["seed"])).toBe(
      "The learner may change the simulation seed. Everything else is fixed by the challenge.",
    );
    expect(formatScenarioControls(["provider-order", "provider-enablement"])).toBe(
      "The learner may change the order of the providers and which providers are enabled. Everything else is fixed by the challenge.",
    );
  });
});
