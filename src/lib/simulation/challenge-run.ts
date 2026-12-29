// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The replayable run of a challenge.
 *
 * A challenge names a scenario, a route, a seed, and the policies. This module turns those into the
 * request the engine runs, so a challenge replays exactly as it was authored. The request is built
 * from the catalog's own providers, so a challenge never invents a provider.
 */

import { createDefaultProviderConfigs, getDefaultProviderBehavior } from "@/lib/providers/catalog";
import { cloneBehaviorProfile } from "@/lib/simulation/behavior-profile";
import { hashText } from "@/lib/simulation/hash";
import { getSimulationScenario } from "@/lib/simulation/scenarios";
import type { Challenge, ChallengeRouteEntry } from "@/lib/simulation/challenge";
import type { ProviderConfig, SimulationRequest } from "@/lib/simulation/types";

/**
 * Builds the request that runs a challenge.
 *
 * The function either returns the request the engine can run, or the message that explains why the
 * challenge cannot be replayed — for example when its scenario no longer exists.
 */
export function challengeRequest(
  challenge: Challenge,
): { ok: true; request: SimulationRequest } | { ok: false; message: string } {
  const scenario = getSimulationScenario(challenge.scenarioId);
  if (!scenario) {
    return {
      ok: false,
      message: `The scenario "${challenge.scenarioId}" of this challenge is not available any more.`,
    };
  }

  return {
    ok: true,
    request: {
      providers: challengeProviders(challenge),
      scenario,
      seed: challenge.seed,
      ...(challenge.retryPolicy ? { retryPolicy: { ...challenge.retryPolicy } } : {}),
      ...(challenge.circuitBreakerPolicy?.enabled
        ? {
            circuitBreakerPolicy: {
              failureThreshold: challenge.circuitBreakerPolicy.failureThreshold,
              recoveryTimeoutMs: challenge.circuitBreakerPolicy.recoveryTimeoutMs,
              successThreshold: challenge.circuitBreakerPolicy.successThreshold,
            },
          }
        : {}),
    },
  };
}

/**
 * Builds the route a challenge starts with.
 *
 * Only the providers the challenge's route names are built, so a challenge never silently gains a
 * provider the author did not put there. Every provider comes from the catalog. A route entry may
 * replace the provider's behavior profile with one the challenge needs, and every profile is
 * copied so an edited one cannot change the catalog's own profile.
 */
export function challengeProviders(challenge: Challenge): ProviderConfig[] {
  const catalog = new Map(
    createDefaultProviderConfigs().map((provider) => [provider.id, provider]),
  );

  return challenge.route.map((entry) => {
    const provider = catalog.get(entry.providerId);
    if (!provider) {
      throw new Error(`The challenge names a provider that does not exist: "${entry.providerId}".`);
    }

    const behavior = entry.behavior ?? getDefaultProviderBehavior(provider.id);
    return {
      ...provider,
      enabled: entry.enabled,
      priority: entry.priority,
      ...(behavior ? { behavior: cloneBehaviorProfile(behavior) } : {}),
    };
  });
}

/**
 * The deterministic replay identifier of a challenge.
 *
 * The identifier names the challenge, its version, and the configuration it starts with, so the
 * same challenge always replays the same way. It never depends on an ambient random value or on a
 * timestamp.
 */
export function challengeReplayKey(challenge: Challenge): string {
  const parts = [
    challenge.id,
    challenge.version,
    challenge.scenarioId,
    String(challenge.seed),
    challenge.route.map(routeKey).join(","),
    String(challenge.retryPolicy?.maxRetries ?? 0),
    String(challenge.retryPolicy?.backoffMs ?? 0),
    String(challenge.retryPolicy?.jitterMs ?? 0),
    String(challenge.retryPolicy?.retryAmbiguousWithIdempotency ?? false),
    String(challenge.circuitBreakerPolicy?.enabled ?? false),
    String(challenge.circuitBreakerPolicy?.failureThreshold ?? 0),
    String(challenge.circuitBreakerPolicy?.recoveryTimeoutMs ?? 0),
    String(challenge.circuitBreakerPolicy?.successThreshold ?? 0),
  ];

  return `challenge-${hashText(parts.join("|"))}`;
}

/** The replay key of one route entry. */
function routeKey(entry: ChallengeRouteEntry): string {
  const behavior = entry.behavior;
  const behaviorKey = behavior
    ? [
        behavior.availability,
        behavior.reliability,
        behavior.latency.minMs,
        behavior.latency.maxMs,
        behavior.rateLimit?.limit ?? "",
        behavior.rateLimit?.windowMs ?? "",
        behavior.quota?.limit ?? "",
        ...behavior.errorMix.map((mix) => `${mix.category}:${mix.weight}`),
      ].join(",")
    : "";

  return [entry.providerId, entry.enabled, entry.priority, behaviorKey].join(":");
}
