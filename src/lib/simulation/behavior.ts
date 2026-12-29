// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The provider behavior models: availability, reliability, latency, rate limits, and quotas.
 *
 * Every decision here is drawn from the injected random source, so a run stays reproducible from
 * its seed. The resolver never decides that a provider accepted the message unless the lifecycle
 * says so, and it never turns an unknown acceptance into a safe failover.
 */

import type {
  AttemptOutcome,
  FailureCategory,
  ProviderBehaviorProfile,
} from "@/lib/simulation/types";
import { selectWeighted, type RandomSource, type WeightedItem } from "@/lib/simulation/random";
import { SimulationConfigurationError } from "@/lib/simulation/validation";

/**
 * The attempt outcome each failure category describes.
 *
 * The categories that describe a definitive refusal map to `rejected`, so a failover after them is
 * safe. `timeout` and `unknown` map to an unknown acceptance, which stops the route.
 */
const OUTCOME_BY_CATEGORY: Record<FailureCategory, AttemptOutcome> = {
  none: "delivered",
  network: "rejected",
  "rate-limit": "rejected",
  "provider-error": "rejected",
  unavailable: "unavailable",
  "delivery-failure": "delivery-failed",
  "quota-exhausted": "rejected",
  "accepted-unconfirmed": "accepted",
  timeout: "timeout",
  unknown: "ambiguous",
};

const MESSAGES_BY_CATEGORY: Record<FailureCategory, string> = {
  none: "Simulated delivery was confirmed.",
  network: "Simulated network failure before acceptance.",
  "rate-limit": "Simulated provider rate limit rejected the request.",
  "provider-error": "Simulated provider error rejected the request.",
  unavailable: "Simulated provider is unavailable and did not accept the message.",
  "delivery-failure": "Simulated provider accepted the message, then the delivery failed.",
  "quota-exhausted": "Simulated provider quota is exhausted, so the request was rejected.",
  "accepted-unconfirmed": "Simulated provider accepted the message; delivery was not confirmed.",
  timeout: "Simulated request timed out before acceptance was known.",
  unknown: "Simulated provider response left acceptance unknown.",
};

/** The state one provider accumulates during a run. */
export interface ProviderRuntimeState {
  readonly providerId: string;
  /** The simulated timestamps of the requests this provider actually received. */
  readonly requestTimestampsMs: number[];
  /** How many messages this provider accepted during the run. */
  acceptedMessages: number;
}

export interface BehaviorResolution {
  readonly outcome: AttemptOutcome;
  readonly failureCategory: FailureCategory;
  readonly message: string;
  readonly latencyMs: number;
}

export function createProviderRuntimeState(providerId: string): ProviderRuntimeState {
  return { providerId, requestTimestampsMs: [], acceptedMessages: 0 };
}

/**
 * Resolves one attempt from the provider's behavior profile.
 *
 * The order mirrors how a real provider behaves. The provider answers within its latency range,
 * then either the request never reaches it, the provider refuses it because its quota or rate
 * limit is exhausted, or the request is accepted and the attempt either confirms the delivery or
 * produces one of the failures in the provider's mix.
 */
export function resolveBehaviorAttempt(input: {
  profile: ProviderBehaviorProfile;
  state: ProviderRuntimeState;
  nowMs: number;
  randomSource: RandomSource;
}): BehaviorResolution {
  const { profile, state, nowMs, randomSource } = input;
  const latencyMs = drawLatency(profile, randomSource);

  if (!isReachable(profile, randomSource)) {
    return createResolution("unavailable", latencyMs);
  }

  if (isQuotaExhausted(profile, state)) {
    return createResolution("quota-exhausted", latencyMs);
  }

  if (isRateLimited(profile, state, nowMs)) {
    return createResolution("rate-limit", latencyMs);
  }

  state.requestTimestampsMs.push(nowMs);

  if (isConfirmedDelivery(profile, randomSource)) {
    state.acceptedMessages += 1;
    return createResolution("none", latencyMs);
  }

  const category = drawFailureCategory(profile, randomSource);
  const resolution = createResolution(category, latencyMs);
  if (resolution.outcome === "accepted" || resolution.outcome === "delivery-failed") {
    state.acceptedMessages += 1;
  }

  return resolution;
}

/** Reports whether a provider has no quota left to accept another message. */
export function isQuotaExhausted(
  profile: ProviderBehaviorProfile,
  state: ProviderRuntimeState,
): boolean {
  return profile.quota !== undefined && state.acceptedMessages >= profile.quota.limit;
}

/**
 * Reports whether a provider is throttling.
 *
 * The window is measured in simulated time: a request counts against the limit when the provider
 * already answered `limit` requests inside the last `windowMs`.
 */
export function isRateLimited(
  profile: ProviderBehaviorProfile,
  state: ProviderRuntimeState,
  nowMs: number,
): boolean {
  if (profile.rateLimit === undefined) {
    return false;
  }

  const windowStart = nowMs - profile.rateLimit.windowMs;
  const requestsInWindow = state.requestTimestampsMs.filter(
    (timestamp) => timestamp >= windowStart && timestamp <= nowMs,
  ).length;

  return requestsInWindow >= profile.rateLimit.limit;
}

function isReachable(profile: ProviderBehaviorProfile, randomSource: RandomSource): boolean {
  return randomSource.next() < profile.availability;
}

function isConfirmedDelivery(
  profile: ProviderBehaviorProfile,
  randomSource: RandomSource,
): boolean {
  return randomSource.next() < profile.reliability;
}

function drawLatency(profile: ProviderBehaviorProfile, randomSource: RandomSource): number {
  const span = profile.latency.maxMs - profile.latency.minMs;
  if (span <= 0) {
    return profile.latency.minMs;
  }
  return profile.latency.minMs + Math.floor(randomSource.next() * (span + 1));
}

function drawFailureCategory(
  profile: ProviderBehaviorProfile,
  randomSource: RandomSource,
): FailureCategory {
  if (profile.errorMix.length === 0) {
    throw new SimulationConfigurationError([
      "A provider behavior profile needs at least one failure category.",
    ]);
  }

  const candidates: WeightedItem<FailureCategory>[] = profile.errorMix.map((entry) => ({
    value: entry.category,
    weight: entry.weight,
  }));

  return selectWeighted(candidates, randomSource.next());
}

function createResolution(category: FailureCategory, latencyMs: number): BehaviorResolution {
  return {
    outcome: OUTCOME_BY_CATEGORY[category],
    failureCategory: category,
    message: MESSAGES_BY_CATEGORY[category],
    latencyMs,
  };
}
