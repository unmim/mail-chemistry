// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The reproducible scenario references of the authored challenges.
 *
 * A reference is the exact configuration a challenge starts with: the scenario, the seed, the
 * route, the policies, the controls, the expected outcome, and the deterministic replay key. Every
 * field is derived from the challenge and the catalogs, so the reference can never drift from the
 * challenge it describes and an edited challenge can never leave a stale copy behind.
 *
 * The reference is data about a challenge, never a new rule. It never changes a challenge, a run,
 * or an executable rule of the engine, and every state it names is simulated.
 */

import type { Challenge, ChallengeControl } from "@/lib/simulation/challenge";
import { challengeReplayKey } from "@/lib/simulation/challenge-run";
import { resolveCircuitBreakerPolicy } from "@/lib/simulation/circuit-breaker";
import { resolveRetryPolicy } from "@/lib/simulation/retry";
import { getSimulationScenario } from "@/lib/simulation/scenarios";
import type {
  DeliveryState,
  ResolvedCircuitBreakerPolicy,
  ResolvedRetryPolicy,
} from "@/lib/simulation/types";
import { SIMULATED_PROVIDERS } from "@/lib/providers/catalog";
import { DELIVERY_STATE_LABELS, STATUS_LABELS } from "@/features/playground/run-labels";

/** One provider in the challenge's starting route, as the reference shows it. */
export interface ScenarioReferenceRouteStep {
  /** The provider's place in the route. */
  priority: number;
  /** The fictional provider's catalog name. */
  providerName: string;
  /** Whether the challenge starts with the provider enabled. */
  enabled: boolean;
  /** Whether the challenge pins the provider's behavior or uses the catalog profile. */
  behaviorPinned: boolean;
}

/** One attempt of the challenge's expected outcome. */
export interface ScenarioReferenceAttempt {
  /** The fictional provider's catalog name. */
  providerName: string;
  /** The delivery state the attempt reaches, in the interface's own wording. */
  stateLabel: string;
}

/** The reproducible reference of a challenge's starting configuration. */
export interface ScenarioReference {
  challengeVersion: string;
  replayKey: string;
  scenarioId: string;
  scenarioTitle: string;
  seed: number;
  route: readonly ScenarioReferenceRouteStep[];
  retryPolicy: ResolvedRetryPolicy;
  circuitBreakerPolicy: ResolvedCircuitBreakerPolicy;
  controls: readonly ChallengeControl[];
  expectedStatusLabel: string;
  expectedAttempts: readonly ScenarioReferenceAttempt[];
}

/** Either the reference of a valid challenge, or why it cannot be shown. */
export type ScenarioReferenceResult =
  { ok: true; reference: ScenarioReference } | { ok: false; message: string };

/** The catalog names of the fictional providers. */
function providerNames(): Map<string, string> {
  return new Map(SIMULATED_PROVIDERS.map((provider) => [provider.id, provider.name]));
}

/**
 * Builds the reproducible reference of a challenge.
 *
 * The function reads the scenario, the provider names, the policies, and the replay key from the
 * challenge and the catalogs. It either returns the reference, or the message that says why the
 * challenge cannot be referenced — for example when its scenario no longer exists.
 */
export function buildScenarioReference(challenge: Challenge): ScenarioReferenceResult {
  const scenario = getSimulationScenario(challenge.scenarioId);
  if (!scenario) {
    return {
      ok: false,
      message: `The scenario "${challenge.scenarioId}" of this challenge is not available any more.`,
    };
  }

  const names = providerNames();
  const route = routeReferenceSteps(challenge, names);
  if (!route) {
    return { ok: false, message: "This challenge names a provider that does not exist." };
  }

  const expectedAttempts = expectedReferenceAttempts(challenge, names);
  if (!expectedAttempts) {
    return { ok: false, message: "This challenge describes an outcome with an unknown provider." };
  }

  return {
    ok: true,
    reference: {
      challengeVersion: challenge.version,
      replayKey: challengeReplayKey(challenge),
      scenarioId: scenario.id,
      scenarioTitle: scenario.name,
      seed: challenge.seed,
      route,
      retryPolicy: resolveRetryPolicy(challenge.retryPolicy),
      circuitBreakerPolicy: resolveCircuitBreakerPolicy(challenge.circuitBreakerPolicy),
      controls: [...challenge.availableControls],
      expectedStatusLabel: STATUS_LABELS[challenge.expectedOutcome.status],
      expectedAttempts,
    },
  };
}

/** Reads the challenge's starting route in priority order, or `undefined` for an unknown provider. */
function routeReferenceSteps(
  challenge: Challenge,
  names: ReadonlyMap<string, string>,
): ScenarioReferenceRouteStep[] | undefined {
  const ordered = [...challenge.route].sort((first, second) => first.priority - second.priority);
  const steps: ScenarioReferenceRouteStep[] = [];

  for (const entry of ordered) {
    const providerName = names.get(entry.providerId);
    if (!providerName) {
      return undefined;
    }
    steps.push({
      priority: entry.priority,
      providerName,
      enabled: entry.enabled,
      behaviorPinned: entry.behavior !== undefined,
    });
  }

  return steps;
}

/** Reads the attempts of the expected outcome, or `undefined` for an unknown provider. */
function expectedReferenceAttempts(
  challenge: Challenge,
  names: ReadonlyMap<string, string>,
): ScenarioReferenceAttempt[] | undefined {
  const { attemptedProviderIds, attemptStates } = challenge.expectedOutcome;
  const attempts: ScenarioReferenceAttempt[] = [];

  for (const [index, providerId] of attemptedProviderIds.entries()) {
    const providerName = names.get(providerId);
    const state: DeliveryState | undefined = attemptStates[index];
    if (!providerName || !state) {
      return undefined;
    }
    attempts.push({ providerName, stateLabel: DELIVERY_STATE_LABELS[state] });
  }

  return attempts;
}

/** Describes the resolved retry policy in plain words. */
export function formatRetryPolicy(policy: ResolvedRetryPolicy): string {
  const attempts = policy.maxRetries === 1 ? "1 retry" : `${policy.maxRetries} retries`;
  const ambiguous = policy.retryAmbiguousWithIdempotency
    ? "ambiguous outcomes are retried only when the provider supports idempotency"
    : "ambiguous outcomes are never retried";

  return `Up to ${attempts} (${policy.backoffMs} ms backoff, ${policy.jitterMs} ms jitter); ${ambiguous}.`;
}

/** Describes the resolved circuit-breaker policy in plain words. */
export function formatCircuitBreakerPolicy(policy: ResolvedCircuitBreakerPolicy): string {
  if (!policy.enabled) {
    return "Off; the challenge runs without a circuit breaker.";
  }

  const probes = policy.successThreshold === 1 ? "probe" : "probes";
  return `Opens after ${policy.failureThreshold} consecutive definitive failures, waits ${policy.recoveryTimeoutMs} ms before a single recovery probe, and closes after ${policy.successThreshold} successful ${probes}.`;
}

/** The name of every control a challenge can allow, in the interface's words. */
const CONTROL_NAMES: Record<ChallengeControl, string> = {
  "provider-order": "the order of the providers",
  "provider-enablement": "which providers are enabled",
  seed: "the simulation seed",
  "retry-policy": "the retry policy",
  "circuit-breaker": "the circuit breaker",
  "provider-profile": "the provider profiles",
};

/** Describes the controls a challenge allows, in plain words. */
export function formatScenarioControls(controls: readonly ChallengeControl[]): string {
  if (controls.length === 0) {
    return "None; the challenge fixes the whole configuration.";
  }

  const names = controls.map((control) => CONTROL_NAMES[control]);
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `The learner may change ${list}. Everything else is fixed by the challenge.`;
}
