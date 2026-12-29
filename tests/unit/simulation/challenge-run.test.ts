// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { getDefaultProviderBehavior } from "@/lib/providers/catalog";
import { simulateFailover } from "@/lib/simulation/engine";
import {
  challengeProviders,
  challengeReplayKey,
  challengeRequest,
} from "@/lib/simulation/challenge-run";
import type { Challenge } from "@/lib/simulation/challenge";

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
      { providerId: "beacon", enabled: false, priority: 2 },
      { providerId: "cobalt", enabled: true, priority: 3 },
    ],
    availableControls: ["provider-order", "provider-enablement"],
    simulationRules: ["The route only moves after a definitive, non-delivering outcome."],
    expectedOutcome: {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["northstar", "cobalt"],
      attemptStates: ["rejected-before-acceptance", "delivery-confirmed"],
      finalProviderId: "cobalt",
      explanation:
        "Northstar Mail rejected before accepting the message, so Cobalt Relay could safely take it.",
    },
    acceptableOutcomes: [],
    tradeOff: "A faster fallback costs the route a provider it trusts less.",
  };
}

describe("challengeProviders", () => {
  it("builds the route the challenge starts with", () => {
    const providers = challengeProviders(fixtureChallenge());

    expect(providers.find((provider) => provider.id === "beacon")?.enabled).toBe(false);
    expect(providers.find((provider) => provider.id === "cobalt")?.priority).toBe(3);
  });

  it("never adds a provider the challenge's route does not name", () => {
    const challenge = fixtureChallenge();

    const providers = challengeProviders({
      ...challenge,
      route: [{ providerId: "northstar", enabled: true, priority: 1 }],
    });

    expect(providers.map((provider) => provider.id)).toEqual(["northstar"]);
  });

  it("reports a provider that does not exist", () => {
    const challenge = fixtureChallenge();

    expect(() =>
      challengeProviders({
        ...challenge,
        route: [{ providerId: "teleport", enabled: true, priority: 1 }],
      }),
    ).toThrow('The challenge names a provider that does not exist: "teleport".');
  });

  it("keeps the catalog's own behavior profile", () => {
    const providers = challengeProviders(fixtureChallenge());
    const northstar = providers.find((provider) => provider.id === "northstar");

    expect(northstar?.behavior).toEqual(getDefaultProviderBehavior("northstar"));
  });

  it("replaces a behavior profile the challenge names", () => {
    const challenge = fixtureChallenge();
    const behavior = {
      availability: 0.5,
      reliability: 0.5,
      errorMix: [{ category: "network" as const, weight: 1 }],
      latency: { minMs: 10, maxMs: 20 },
    };
    const providers = challengeProviders({
      ...challenge,
      route: [{ providerId: "northstar", enabled: true, priority: 1, behavior }],
    });

    expect(providers.find((provider) => provider.id === "northstar")?.behavior).toEqual(behavior);
  });

  it("never changes the catalog's own behavior profile", () => {
    const challenge = fixtureChallenge();
    const behavior = {
      availability: 0.5,
      reliability: 0.5,
      errorMix: [{ category: "network" as const, weight: 1 }],
      latency: { minMs: 10, maxMs: 20 },
    };

    challengeProviders({
      ...challenge,
      route: [{ providerId: "northstar", enabled: true, priority: 1, behavior }],
    });

    expect(getDefaultProviderBehavior("northstar")?.availability).toBe(0.97);
  });
});

describe("challengeRequest", () => {
  it("builds the request that runs the challenge", () => {
    const request = challengeRequest(fixtureChallenge());

    expect(request.ok).toBe(true);
    if (!request.ok) {
      return;
    }
    expect(request.request.seed).toBe(1);
    expect(request.request.scenario.id).toBe("fallback-success");
  });

  it("leaves the circuit breaker out when the challenge does not use one", () => {
    const request = challengeRequest(fixtureChallenge());

    expect(request.ok).toBe(true);
    if (!request.ok) {
      return;
    }
    expect(request.request.circuitBreakerPolicy).toBeUndefined();
  });

  it("passes the circuit breaker on when the challenge uses one", () => {
    const request = challengeRequest({
      ...fixtureChallenge(),
      circuitBreakerPolicy: {
        enabled: true,
        failureThreshold: 2,
        recoveryTimeoutMs: 1_000,
        successThreshold: 1,
      },
    });

    expect(request.ok).toBe(true);
    if (!request.ok) {
      return;
    }
    expect(request.request.circuitBreakerPolicy?.failureThreshold).toBe(2);
  });

  it("passes the retry policy on", () => {
    const request = challengeRequest({
      ...fixtureChallenge(),
      retryPolicy: {
        maxRetries: 2,
        backoffMs: 500,
        jitterMs: 0,
        retryAmbiguousWithIdempotency: false,
      },
    });

    expect(request.ok).toBe(true);
    if (!request.ok) {
      return;
    }
    expect(request.request.retryPolicy?.maxRetries).toBe(2);
  });

  it("reports a scenario that is not available any more", () => {
    const request = challengeRequest({ ...fixtureChallenge(), scenarioId: "gone" });

    expect(request.ok).toBe(false);
    if (request.ok) {
      return;
    }
    expect(request.message).toContain("gone");
  });

  it("runs the challenge exactly as the engine recorded it", () => {
    const request = challengeRequest(fixtureChallenge());
    if (!request.ok) {
      throw new Error(request.message);
    }

    const first = simulateFailover(request.request);
    const replay = challengeRequest(fixtureChallenge());
    if (!replay.ok) {
      throw new Error(replay.message);
    }
    const second = simulateFailover(replay.request);

    expect(second.attempts.map((attempt) => attempt.providerId)).toEqual(
      first.attempts.map((attempt) => attempt.providerId),
    );
    expect(second.status).toBe(first.status);
  });
});

describe("challengeReplayKey", () => {
  it("is the same for the same challenge", () => {
    expect(challengeReplayKey(fixtureChallenge())).toBe(challengeReplayKey(fixtureChallenge()));
  });

  it("changes when the seed changes", () => {
    expect(challengeReplayKey({ ...fixtureChallenge(), seed: 7 })).not.toBe(
      challengeReplayKey(fixtureChallenge()),
    );
  });

  it("changes when the route changes", () => {
    const challenge = fixtureChallenge();

    expect(
      challengeReplayKey({ ...challenge, route: [{ ...challenge.route[0]!, enabled: false }] }),
    ).not.toBe(challengeReplayKey(challenge));
  });

  it("changes when the version changes", () => {
    expect(challengeReplayKey({ ...fixtureChallenge(), version: "2.0.0" })).not.toBe(
      challengeReplayKey(fixtureChallenge()),
    );
  });

  it("names the challenge it belongs to", () => {
    expect(challengeReplayKey(fixtureChallenge())).toMatch(/^challenge-[0-9a-f]{8}$/);
  });

  it("changes when the retry policy changes", () => {
    const challenge = fixtureChallenge();

    expect(
      challengeReplayKey({
        ...challenge,
        retryPolicy: {
          maxRetries: 2,
          backoffMs: 500,
          jitterMs: 0,
          retryAmbiguousWithIdempotency: false,
        },
      }),
    ).not.toBe(challengeReplayKey(challenge));
  });

  it("never depends on an ambient random value", () => {
    const keys = new Set(Array.from({ length: 5 }, () => challengeReplayKey(fixtureChallenge())));

    expect(keys.size).toBe(1);
  });
});
