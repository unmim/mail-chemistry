// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { simulateFailover } from "@/lib/simulation/engine";
import { evaluateChallenge } from "@/lib/simulation/challenge-outcome";
import { parseChallenge, serializeChallenge } from "@/lib/simulation/challenge-format";
import type { Challenge } from "@/lib/simulation/challenge";
import { MAX_BACKOFF_MS } from "@/lib/simulation/retry";
import {
  challengeProviders,
  challengeReplayKey,
  challengeRequest,
} from "@/lib/simulation/challenge-run";
import {
  DEFAULT_INCIDENT_CHALLENGE_ID,
  getIncidentChallenge,
  INCIDENT_CHALLENGES,
  isIncidentChallengeId,
  validateIncidentChallenges,
} from "@/lib/simulation/challenges";

const primaryOutage = INCIDENT_CHALLENGES[0];
const primaryThrottle = INCIDENT_CHALLENGES[1];
const primaryTimeout: Challenge = INCIDENT_CHALLENGES[2];

describe("the incident challenge catalog", () => {
  it("has no authoring problems", () => {
    expect(validateIncidentChallenges()).toEqual([]);
  });

  it("never repeats a challenge identifier", () => {
    const ids = INCIDENT_CHALLENGES.map((challenge) => challenge.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("opens with a known challenge", () => {
    expect(DEFAULT_INCIDENT_CHALLENGE_ID).toBe(primaryOutage.id);
    expect(getIncidentChallenge(DEFAULT_INCIDENT_CHALLENGE_ID)).toBe(primaryOutage);
  });

  it("finds a challenge by its identifier", () => {
    expect(isIncidentChallengeId("primary-outage")).toBe(true);
    expect(getIncidentChallenge("primary-outage")).toBeDefined();
  });

  it("reports an unknown challenge instead of substituting another one", () => {
    expect(isIncidentChallengeId("gone")).toBe(false);
    expect(getIncidentChallenge("gone")).toBeUndefined();
  });

  it("never carries a recipient, a message, or a credential", () => {
    const text = JSON.stringify(INCIDENT_CHALLENGES).toLowerCase();

    expect(text).not.toContain("password");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("api_key");
    expect(text).not.toContain("recipient");
  });
});

describe("the primary-outage challenge", () => {
  it("runs through the engine and reaches its expected outcome", () => {
    const request = challengeRequest(primaryOutage);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const result = simulateFailover(request.request);
    const evaluation = evaluateChallenge(primaryOutage, result);

    expect(evaluation.expected).toBe(true);
    expect(evaluation.points).toBe(100);
    expect(evaluation.outcome?.finalProviderId).toBe("beacon");
  });

  it("produces the same run every time", () => {
    const request = challengeRequest(primaryOutage);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const first = simulateFailover(request.request);
    const second = simulateFailover(request.request);

    expect(second.attempts.map((attempt) => attempt.providerId)).toEqual(
      first.attempts.map((attempt) => attempt.providerId),
    );
    expect(second.status).toBe(first.status);
  });

  it("produces the same run for a different seed", () => {
    const request = challengeRequest(primaryOutage);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const first = simulateFailover(request.request);
    const second = simulateFailover({ ...request.request, seed: 987_654 });

    expect(second.attempts.map((attempt) => attempt.outcome)).toEqual(
      first.attempts.map((attempt) => attempt.outcome),
    );
    expect(second.status).toBe(first.status);
  });

  it("shows the primary failing before acceptance and the fallback confirming", () => {
    const request = challengeRequest(primaryOutage);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const result = simulateFailover(request.request);

    expect(result.attempts.map((attempt) => attempt.providerId)).toEqual(["northstar", "beacon"]);
    expect(result.attempts.map((attempt) => attempt.deliveryState)).toEqual([
      "rejected-before-acceptance",
      "delivery-confirmed",
    ]);
    expect(result.status).toBe("simulated-delivery-confirmed");
  });

  it("scores a run that bypassed the primary as an acceptable outcome", () => {
    const request = challengeRequest(primaryOutage);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const providers = challengeProviders(primaryOutage).map((provider) =>
      provider.id === "northstar" ? { ...provider, enabled: false } : provider,
    );
    const result = simulateFailover({ ...request.request, providers });
    const evaluation = evaluateChallenge(primaryOutage, result);

    expect(evaluation.expected).toBe(false);
    expect(evaluation.points).toBe(50);
    expect(evaluation.outcome?.finalProviderId).toBe("beacon");
  });

  it("scores a run that lost the message with no points", () => {
    const request = challengeRequest(primaryOutage);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const providers = challengeProviders(primaryOutage).map((provider) =>
      provider.id === "northstar" ? provider : { ...provider, enabled: false },
    );
    const result = simulateFailover({ ...request.request, providers });
    const evaluation = evaluateChallenge(primaryOutage, result);

    expect(evaluation.outcome).toBeNull();
    expect(evaluation.points).toBe(0);
    expect(result.status).toBe("simulated-failure");
  });

  it("never rewards a run that continued after an ambiguous result", () => {
    const outcomes = primaryOutage.acceptableOutcomes.map((outcome) => outcome.status);

    expect(outcomes).not.toContain("simulated-ambiguous");
    expect(primaryOutage.expectedOutcome.status).not.toBe("simulated-ambiguous");
  });

  it("lets the learner change the route and nothing else", () => {
    expect([...primaryOutage.availableControls].sort()).toEqual([
      "provider-enablement",
      "provider-order",
    ]);
  });

  it("carries a learning objective, a trade-off, a score, and hints", () => {
    expect(primaryOutage.learningObjective.length).toBeGreaterThan(0);
    expect(primaryOutage.tradeOff.length).toBeGreaterThan(0);
    expect(primaryOutage.score).toEqual({ expectedPoints: 100, acceptablePoints: 50 });
    expect(primaryOutage.hints?.length).toBeGreaterThan(0);
  });

  it("round-trips through the versioned challenge document", () => {
    const document = serializeChallenge(primaryOutage);

    expect(parseChallenge(JSON.stringify(document))).toEqual(primaryOutage);
  });

  it("keeps the same replay key every time", () => {
    expect(challengeReplayKey(primaryOutage)).toBe(challengeReplayKey(primaryOutage));
    expect(challengeReplayKey(primaryOutage)).toMatch(/^challenge-[0-9a-f]{8}$/);
  });

  it("replays the same run from the same challenge", () => {
    const request = challengeRequest(primaryOutage);
    if (!request.ok) {
      throw new Error(request.message);
    }

    const replay = simulateFailover(request.request);
    const evaluation = evaluateChallenge(primaryOutage, replay);

    expect(evaluation.expected).toBe(true);
  });
});

describe("the primary-throttle challenge", () => {
  /** Builds the request the challenge starts with. */
  function request() {
    const built = challengeRequest(primaryThrottle);
    if (!built.ok) {
      throw new Error(built.message);
    }
    return built.request;
  }

  it("reaches its expected outcome with the challenge's own policies", () => {
    const result = simulateFailover(request());
    const evaluation = evaluateChallenge(primaryThrottle, result);

    expect(evaluation.expected).toBe(true);
    expect(evaluation.points).toBe(100);
    expect(evaluation.outcome?.finalProviderId).toBe("beacon");
  });

  it("shows the primary throttling before acceptance and the fallback confirming", () => {
    const result = simulateFailover(request());

    expect(result.attempts.map((attempt) => attempt.providerId)).toEqual(["northstar", "beacon"]);
    expect(result.attempts.map((attempt) => attempt.deliveryState)).toEqual([
      "rejected-before-acceptance",
      "delivery-confirmed",
    ]);
    expect(result.attempts[0]?.failureCategory).toBe("rate-limit");
  });

  it("produces the same run for a different seed", () => {
    const first = simulateFailover(request());
    const second = simulateFailover({ ...request(), seed: 987_654 });

    expect(second.attempts.map((attempt) => attempt.outcome)).toEqual(
      first.attempts.map((attempt) => attempt.outcome),
    );
    expect(second.status).toBe(first.status);
  });

  it("scores a run that retried the throttling provider as an acceptable outcome", () => {
    const result = simulateFailover({
      ...request(),
      retryPolicy: { ...request().retryPolicy, maxRetries: 1 },
    });
    const evaluation = evaluateChallenge(primaryThrottle, result);

    expect(evaluation.expected).toBe(false);
    expect(evaluation.points).toBe(50);
    expect(result.attempts.map((attempt) => attempt.providerId)).toEqual([
      "northstar",
      "northstar",
      "beacon",
    ]);
  });

  it("keeps the retry from hammering the throttling provider", () => {
    const result = simulateFailover({
      ...request(),
      retryPolicy: { ...request().retryPolicy, maxRetries: 5 },
    });

    expect(result.attempts.map((attempt) => attempt.providerId)).toEqual([
      "northstar",
      "northstar",
      "beacon",
    ]);
  });

  it("throttles the retry as well, because the rate-limit window is still open", () => {
    const result = simulateFailover({
      ...request(),
      retryPolicy: { ...request().retryPolicy, maxRetries: 1 },
    });

    expect(result.attempts.map((attempt) => attempt.failureCategory)).toEqual([
      "rate-limit",
      "rate-limit",
      "none",
    ]);
  });

  it("scores a route that bypassed the primary as an acceptable outcome", () => {
    const providers = challengeProviders(primaryThrottle).map((provider) =>
      provider.id === "northstar" ? { ...provider, enabled: false } : provider,
    );
    const result = simulateFailover({ ...request(), providers });
    const evaluation = evaluateChallenge(primaryThrottle, result);

    expect(evaluation.expected).toBe(false);
    expect(evaluation.points).toBe(50);
    expect(evaluation.outcome?.finalProviderId).toBe("beacon");
  });

  it("scores a route that skipped the first fallback as an acceptable outcome", () => {
    const providers = challengeProviders(primaryThrottle).map((provider) =>
      provider.id === "beacon" ? { ...provider, enabled: false } : provider,
    );
    const result = simulateFailover({ ...request(), providers });
    const evaluation = evaluateChallenge(primaryThrottle, result);

    expect(evaluation.points).toBe(50);
    expect(evaluation.outcome?.finalProviderId).toBe("cobalt");
  });

  it("scores a run that lost the message with no points", () => {
    const providers = challengeProviders(primaryThrottle).map((provider) =>
      provider.id === "northstar" ? provider : { ...provider, enabled: false },
    );
    const result = simulateFailover({ ...request(), providers });
    const evaluation = evaluateChallenge(primaryThrottle, result);

    expect(evaluation.outcome).toBeNull();
    expect(evaluation.points).toBe(0);
    expect(result.status).toBe("simulated-failure");
  });

  it("never rewards a run that continued after an ambiguous result", () => {
    const statuses = [
      primaryThrottle.expectedOutcome.status,
      ...primaryThrottle.acceptableOutcomes.map((outcome) => outcome.status),
    ];

    expect(statuses).not.toContain("simulated-ambiguous");
  });

  it("lets the learner change the route and the retry policy", () => {
    expect([...primaryThrottle.availableControls].sort()).toEqual([
      "provider-enablement",
      "provider-order",
      "retry-policy",
    ]);
  });

  it("pins a circuit breaker that stops the route from hammering the provider", () => {
    expect(primaryThrottle.circuitBreakerPolicy?.enabled).toBe(true);
    expect(primaryThrottle.circuitBreakerPolicy?.failureThreshold).toBe(2);
  });

  it("stops a retry inside one run whatever schedule the retry control builds", () => {
    const built = challengeRequest(primaryThrottle);
    if (!built.ok) {
      throw new Error(built.message);
    }

    const result = simulateFailover({
      ...built.request,
      retryPolicy: {
        maxRetries: 5,
        backoffMs: MAX_BACKOFF_MS,
        jitterMs: MAX_BACKOFF_MS,
        retryAmbiguousWithIdempotency: false,
      },
      seed: 987_654,
    });

    expect(result.attempts.map((attempt) => attempt.providerId)).toEqual([
      "northstar",
      "northstar",
      "beacon",
    ]);
    expect(evaluateChallenge(primaryThrottle, result).points).toBe(50);
  });

  it("round-trips through the versioned challenge document", () => {
    const document = serializeChallenge(primaryThrottle);

    expect(parseChallenge(JSON.stringify(document))).toEqual(primaryThrottle);
  });

  it("keeps the same replay key every time", () => {
    expect(challengeReplayKey(primaryThrottle)).toBe(challengeReplayKey(primaryThrottle));
    expect(challengeReplayKey(primaryThrottle)).not.toBe(challengeReplayKey(primaryOutage));
  });
});

describe("the primary-timeout challenge", () => {
  /** Builds the request the challenge starts with. */
  function request() {
    const built = challengeRequest(primaryTimeout);
    if (!built.ok) {
      throw new Error(built.message);
    }
    return built.request;
  }

  it("reaches its expected outcome and treats the timeout as ambiguous", () => {
    const result = simulateFailover(request());
    const evaluation = evaluateChallenge(primaryTimeout, result);

    expect(evaluation.expected).toBe(true);
    expect(evaluation.points).toBe(100);
    expect(result.status).toBe("simulated-ambiguous");
    expect(result.finalProviderId).toBe("northstar");
  });

  it("stops the route instead of failing over from the unknown result", () => {
    const result = simulateFailover(request());

    expect(result.attempts.map((attempt) => attempt.providerId)).toEqual(["northstar"]);
    expect(result.attempts.map((attempt) => attempt.deliveryState)).toEqual(["unknown"]);
    expect(result.attempts[0]?.failureCategory).toBe("timeout");
    expect(result.attempts[0]?.decision).toBe("stop");
  });

  it("produces the same run for a different seed", () => {
    const first = simulateFailover(request());
    const second = simulateFailover({ ...request(), seed: 987_654 });

    expect(second.attempts.map((attempt) => attempt.outcome)).toEqual(
      first.attempts.map((attempt) => attempt.outcome),
    );
    expect(second.status).toBe(first.status);
  });

  it("scores a route that took the primary out as an acceptable outcome", () => {
    const providers = challengeProviders(primaryTimeout).map((provider) =>
      provider.id === "northstar" ? { ...provider, enabled: false } : provider,
    );
    const result = simulateFailover({ ...request(), providers });
    const evaluation = evaluateChallenge(primaryTimeout, result);

    expect(evaluation.expected).toBe(false);
    expect(evaluation.points).toBe(50);
    expect(evaluation.outcome?.finalProviderId).toBe("beacon");
  });

  it("scores a route that went straight to the last provider as an acceptable outcome", () => {
    const providers = challengeProviders(primaryTimeout).map((provider) =>
      provider.id === "northstar" || provider.id === "beacon"
        ? { ...provider, enabled: false }
        : provider,
    );
    const result = simulateFailover({ ...request(), providers });
    const evaluation = evaluateChallenge(primaryTimeout, result);

    expect(evaluation.points).toBe(50);
    expect(evaluation.outcome?.finalProviderId).toBe("cobalt");
  });

  it("scores a route that put a reliable provider first as an acceptable outcome", () => {
    const providers = challengeProviders(primaryTimeout).map((provider) =>
      provider.id === "beacon"
        ? { ...provider, priority: 1 }
        : { ...provider, priority: provider.id === "northstar" ? 2 : 3 },
    );
    const result = simulateFailover({ ...request(), providers });
    const evaluation = evaluateChallenge(primaryTimeout, result);

    expect(evaluation.points).toBe(50);
    expect(result.attempts.map((attempt) => attempt.providerId)).toEqual(["beacon"]);
  });

  it("awards no points when no provider is enabled", () => {
    const providers = challengeProviders(primaryTimeout).map((provider) => ({
      ...provider,
      enabled: false,
    }));
    const result = simulateFailover({ ...request(), providers });
    const evaluation = evaluateChallenge(primaryTimeout, result);

    expect(evaluation.outcome).toBeNull();
    expect(evaluation.points).toBe(0);
    expect(result.status).toBe("no-eligible-providers");
  });

  it("never scores a route that continued after the timeout", () => {
    const outcomes = [primaryTimeout.expectedOutcome, ...primaryTimeout.acceptableOutcomes];

    for (const outcome of outcomes) {
      expect(outcome.attemptedProviderIds).toHaveLength(1);
    }
    expect(
      primaryTimeout.acceptableOutcomes.every(
        (outcome) => !outcome.attemptedProviderIds.some((providerId) => providerId === "northstar"),
      ),
    ).toBe(true);
  });

  it("lets the learner change the route and nothing else", () => {
    expect([...primaryTimeout.availableControls].sort()).toEqual([
      "provider-enablement",
      "provider-order",
    ]);
    expect(primaryTimeout.retryPolicy).toBeUndefined();
    expect(primaryTimeout.circuitBreakerPolicy).toBeUndefined();
  });

  it("round-trips through the versioned challenge document", () => {
    const document = serializeChallenge(primaryTimeout);

    expect(parseChallenge(JSON.stringify(document))).toEqual(primaryTimeout);
  });

  it("keeps the same replay key every time", () => {
    expect(challengeReplayKey(primaryTimeout)).toBe(challengeReplayKey(primaryTimeout));
    expect(challengeReplayKey(primaryTimeout)).not.toBe(challengeReplayKey(primaryOutage));
    expect(challengeReplayKey(primaryTimeout)).not.toBe(challengeReplayKey(primaryThrottle));
  });
});
