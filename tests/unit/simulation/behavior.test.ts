// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  createProviderRuntimeState,
  isQuotaExhausted,
  isRateLimited,
  resolveBehaviorAttempt,
  type ProviderRuntimeState,
} from "@/lib/simulation/behavior";
import { getDeliveryState } from "@/lib/simulation/delivery-state";
import type { RandomSource } from "@/lib/simulation/random";
import type { ProviderBehaviorProfile } from "@/lib/simulation/types";
import { SimulationConfigurationError } from "@/lib/simulation/validation";

/** Creates a random source that returns the given values in order. */
function createSequenceSource(values: readonly number[]): RandomSource {
  let index = 0;

  return {
    seed: 0,
    next(): number {
      const value = values[index];
      index += 1;
      if (value === undefined) {
        throw new Error("The random source ran out of values.");
      }
      return value;
    },
  };
}

function createProfile(overrides: Partial<ProviderBehaviorProfile> = {}): ProviderBehaviorProfile {
  return {
    availability: 1,
    reliability: 1,
    errorMix: [{ category: "network", weight: 1 }],
    latency: { minMs: 40, maxMs: 220 },
    ...overrides,
  };
}

function resolve(
  profile: ProviderBehaviorProfile,
  values: readonly number[],
  state: ProviderRuntimeState = createProviderRuntimeState("test-provider"),
  nowMs = 0,
) {
  return resolveBehaviorAttempt({
    profile,
    state,
    nowMs,
    randomSource: createSequenceSource(values),
  });
}

describe("resolveBehaviorAttempt", () => {
  it("draws a response time inside the configured latency range", () => {
    const resolution = resolve(createProfile(), [0.5, 0, 0]);

    expect(resolution.latencyMs).toBe(130);
  });

  it("keeps the response time inside the range for every draw", () => {
    const profile = createProfile({ latency: { minMs: 10, maxMs: 20 } });

    for (const draw of [0, 0.25, 0.5, 0.75, 0.999]) {
      const resolution = resolve(profile, [draw, 0, 0]);
      expect(resolution.latencyMs).toBeGreaterThanOrEqual(10);
      expect(resolution.latencyMs).toBeLessThanOrEqual(20);
    }
  });

  it("reports an unreachable provider as unavailable without an acceptance", () => {
    const resolution = resolve(createProfile({ availability: 0.5 }), [0.1, 0.9, 0]);

    expect(resolution.outcome).toBe("unavailable");
    expect(resolution.failureCategory).toBe("unavailable");
    expect(getDeliveryState(resolution.outcome)).toBe("rejected-before-acceptance");
  });

  it("confirms the delivery when a reachable provider is reliable", () => {
    const state = createProviderRuntimeState("test-provider");
    const resolution = resolve(createProfile({ reliability: 0.9 }), [0.1, 0.5, 0], state);

    expect(resolution.outcome).toBe("delivered");
    expect(resolution.failureCategory).toBe("none");
    expect(state.acceptedMessages).toBe(1);
  });

  it("rejects the request before acceptance when the provider refuses it", () => {
    const profile = createProfile({
      reliability: 0.5,
      errorMix: [{ category: "network", weight: 1 }],
    });

    const resolution = resolve(profile, [0.1, 0.1, 0.9, 0.1]);

    expect(resolution.outcome).toBe("rejected");
    expect(resolution.failureCategory).toBe("network");
    expect(getDeliveryState(resolution.outcome)).toBe("rejected-before-acceptance");
  });

  it("chooses the failure category with the configured weights", () => {
    const profile = createProfile({
      reliability: 0.5,
      errorMix: [
        { category: "network", weight: 1 },
        { category: "provider-error", weight: 1 },
      ],
    });

    expect(resolve(profile, [0.1, 0.1, 0.9, 0.1]).failureCategory).toBe("network");
    expect(resolve(profile, [0.1, 0.1, 0.9, 0.6]).failureCategory).toBe("provider-error");
  });

  it("stops the route when the provider times out", () => {
    const profile = createProfile({
      reliability: 0.5,
      errorMix: [{ category: "timeout", weight: 1 }],
    });

    const resolution = resolve(profile, [0.1, 0.1, 0.9, 0.1]);

    expect(resolution.outcome).toBe("timeout");
    expect(getDeliveryState(resolution.outcome)).toBe("unknown");
  });

  it("reports acceptance without a confirmed delivery", () => {
    const profile = createProfile({
      reliability: 0.5,
      errorMix: [{ category: "accepted-unconfirmed", weight: 1 }],
    });
    const state = createProviderRuntimeState("test-provider");

    const resolution = resolve(profile, [0.1, 0.1, 0.9, 0.1], state);

    expect(resolution.outcome).toBe("accepted");
    expect(resolution.failureCategory).toBe("accepted-unconfirmed");
    expect(getDeliveryState(resolution.outcome)).toBe("provider-accepted");
    expect(state.acceptedMessages).toBe(1);
  });

  it("rejects the request when the provider quota is exhausted", () => {
    const profile = createProfile({ quota: { limit: 0 } });

    const resolution = resolve(profile, [0.1, 0.1, 0.1]);

    expect(resolution.outcome).toBe("rejected");
    expect(resolution.failureCategory).toBe("quota-exhausted");
  });

  it("rejects the request when the provider rate limit is reached", () => {
    const profile = createProfile({ rateLimit: { limit: 0, windowMs: 60_000 } });

    const resolution = resolve(profile, [0.1, 0.1, 0.1]);

    expect(resolution.outcome).toBe("rejected");
    expect(resolution.failureCategory).toBe("rate-limit");
  });

  it("counts a request against the rate limit of the next attempt", () => {
    const profile = createProfile({ rateLimit: { limit: 1, windowMs: 60_000 } });
    const state = createProviderRuntimeState("test-provider");

    const first = resolve(profile, [0.1, 0.1, 0.1], state, 0);
    const second = resolve(profile, [0.1, 0.1, 0.1], state, 100);

    expect(first.failureCategory).toBe("none");
    expect(second.failureCategory).toBe("rate-limit");
  });

  it("forgets a request once the rate limit window has passed", () => {
    const profile = createProfile({ rateLimit: { limit: 1, windowMs: 1_000 } });
    const state = createProviderRuntimeState("test-provider");

    resolve(profile, [0.1, 0.1, 0.1], state, 0);
    const later = resolve(profile, [0.1, 0.1, 0.1], state, 1_500);

    expect(later.failureCategory).toBe("none");
  });

  it("does not count an unreachable request against the rate limit", () => {
    const profile = createProfile({
      availability: 0.5,
      rateLimit: { limit: 1, windowMs: 60_000 },
    });
    const state = createProviderRuntimeState("test-provider");

    resolve(profile, [0.1, 0.9, 0.1], state, 0);
    const second = resolve(profile, [0.1, 0.1, 0.1], state, 100);

    expect(second.failureCategory).toBe("none");
  });

  it("rejects a behavior profile without a failure mix", () => {
    const profile = createProfile({ errorMix: [], reliability: 0.5 });

    expect(() => resolve(profile, [0.1, 0.1, 0.9, 0.1])).toThrow(SimulationConfigurationError);
  });
});

describe("provider runtime state", () => {
  it("reports an exhausted quota", () => {
    const profile = createProfile({ quota: { limit: 1 } });
    const state = createProviderRuntimeState("test-provider");

    expect(isQuotaExhausted(profile, state)).toBe(false);
    resolve(profile, [0.1, 0.1, 0.1], state);
    expect(isQuotaExhausted(profile, state)).toBe(true);
  });

  it("reports no throttling when the provider has no rate limit", () => {
    expect(isRateLimited(createProfile(), createProviderRuntimeState("test-provider"), 0)).toBe(
      false,
    );
  });

  it("reports throttling once the limit is reached inside the window", () => {
    const profile = createProfile({ rateLimit: { limit: 1, windowMs: 60_000 } });
    const state = createProviderRuntimeState("test-provider");

    expect(isRateLimited(profile, state, 0)).toBe(false);
    state.requestTimestampsMs.push(0);
    expect(isRateLimited(profile, state, 100)).toBe(true);
    expect(isRateLimited(profile, state, 61_000)).toBe(false);
  });
});
