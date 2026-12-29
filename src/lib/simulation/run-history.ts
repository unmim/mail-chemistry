// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The named runs a user keeps.
 *
 * A kept run is a record of what already happened: the configuration the run used and the result
 * the engine produced. It never changes an executable rule of the engine, and it never carries a
 * recipient, a message, or a credential.
 */

import { hashText } from "@/lib/simulation/hash";
import { getSimulationScenario } from "@/lib/simulation/scenarios";
import type {
  ProviderConfig,
  ResolvedCircuitBreakerPolicy,
  ResolvedRetryPolicy,
  SimulationRequest,
  SimulationResult,
} from "@/lib/simulation/types";

/** The longest name a kept run may carry. */
export const MAX_RUN_NAME_LENGTH = 80;

/** The configuration one run used. */
export interface RunConfiguration {
  scenarioId: string;
  providers: readonly ProviderConfig[];
  seed: number;
  retryPolicy: ResolvedRetryPolicy;
  circuitPolicy: ResolvedCircuitBreakerPolicy;
}

/** A named run the user kept. */
export interface KeptRun {
  /** A stable identifier derived from the name and the configuration. */
  id: string;
  name: string;
  configuration: RunConfiguration;
  result: SimulationResult;
}

/** Whether a name may be used for a kept run. */
export function isValidRunName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_RUN_NAME_LENGTH;
}

/**
 * Builds the configuration of a finished run.
 *
 * The policies and the seed come from the result itself, so the configuration always describes
 * the run exactly as the engine executed it. Only the route has to be supplied, because the
 * result does not carry the providers the user configured.
 */
export function runConfigurationFrom(
  result: SimulationResult,
  providers: readonly ProviderConfig[],
): RunConfiguration {
  return {
    scenarioId: result.scenarioId,
    providers: providers.map((provider) => ({
      ...provider,
      capabilities: [...provider.capabilities],
      ...(provider.behavior
        ? {
            behavior: {
              ...provider.behavior,
              errorMix: provider.behavior.errorMix.map((entry) => ({ ...entry })),
              ...(provider.behavior.rateLimit
                ? { rateLimit: { ...provider.behavior.rateLimit } }
                : {}),
              ...(provider.behavior.quota ? { quota: { ...provider.behavior.quota } } : {}),
            },
          }
        : {}),
    })),
    seed: result.seed,
    retryPolicy: { ...result.retryPolicy },
    circuitPolicy: { ...result.circuitPolicy },
  };
}

/**
 * Creates a kept run.
 *
 * The identifier is derived from the name and the configuration, so keeping the same run twice
 * replaces the earlier copy instead of filling the history with duplicates. The derivation is
 * deterministic: a kept run never depends on an ambient random value.
 */
export function createKeptRun(
  name: string,
  configuration: RunConfiguration,
  result: SimulationResult,
): KeptRun {
  const trimmed = name.trim();
  return {
    id: `run-${runFingerprint(trimmed, configuration)}`,
    name: trimmed,
    configuration,
    result,
  };
}

/**
 * Builds the request that replays a kept run.
 *
 * The function either returns the request the engine can run, or the message that explains why
 * the run cannot be replayed — for example when the scenario no longer exists.
 */
export function replayRequest(
  configuration: RunConfiguration,
): { ok: true; request: SimulationRequest } | { ok: false; message: string } {
  const scenario = getSimulationScenario(configuration.scenarioId);
  if (!scenario) {
    return {
      ok: false,
      message: `The scenario "${configuration.scenarioId}" of this run is not available any more.`,
    };
  }

  return {
    ok: true,
    request: {
      providers: configuration.providers,
      scenario,
      seed: configuration.seed,
      retryPolicy: configuration.retryPolicy,
      ...(configuration.circuitPolicy.enabled
        ? {
            circuitBreakerPolicy: {
              failureThreshold: configuration.circuitPolicy.failureThreshold,
              recoveryTimeoutMs: configuration.circuitPolicy.recoveryTimeoutMs,
              successThreshold: configuration.circuitPolicy.successThreshold,
            },
          }
        : {}),
    },
  };
}

/**
 * Compares the outcome of two runs.
 *
 * The comparison reads the recorded outcome and the attempt sequence. It never re-derives a
 * decision, so it can only report what the engine already decided.
 */
export function sameRunOutcome(left: SimulationResult, right: SimulationResult): boolean {
  if (left.status !== right.status || left.attempts.length !== right.attempts.length) {
    return false;
  }

  return left.attempts.every((attempt, index) => {
    const other = right.attempts[index];
    return (
      other !== undefined &&
      attempt.providerId === other.providerId &&
      attempt.outcome === other.outcome &&
      attempt.failureCategory === other.failureCategory &&
      attempt.deliveryState === other.deliveryState
    );
  });
}

/** The fingerprint of a name and a configuration. */
function runFingerprint(name: string, configuration: RunConfiguration): string {
  const parts = [
    name,
    configuration.scenarioId,
    String(configuration.seed),
    String(configuration.retryPolicy.maxRetries),
    String(configuration.retryPolicy.backoffMs),
    String(configuration.retryPolicy.jitterMs),
    String(configuration.retryPolicy.retryAmbiguousWithIdempotency),
    String(configuration.circuitPolicy.enabled),
    String(configuration.circuitPolicy.failureThreshold),
    String(configuration.circuitPolicy.recoveryTimeoutMs),
    String(configuration.circuitPolicy.successThreshold),
    ...configuration.providers.map(providerKey),
  ];

  return hashText(parts.join("|"));
}

function providerKey(provider: ProviderConfig): string {
  const behavior = provider.behavior;
  const behaviorKey = behavior
    ? [
        behavior.availability,
        behavior.reliability,
        behavior.latency.minMs,
        behavior.latency.maxMs,
        behavior.rateLimit?.limit ?? "",
        behavior.rateLimit?.windowMs ?? "",
        behavior.quota?.limit ?? "",
        ...behavior.errorMix.map((entry) => `${entry.category}:${entry.weight}`),
      ].join(",")
    : "";

  return [
    provider.id,
    provider.enabled,
    provider.priority,
    provider.capabilities.join("+"),
    behaviorKey,
  ].join(":");
}
