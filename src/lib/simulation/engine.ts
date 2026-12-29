// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The simulation engine.
 *
 * The engine is a pure function of its request: the same providers, scenario, policy, and seed
 * always produce the same attempts, explanations, and events. It performs no I/O, never touches
 * browser globals, and never calls `Math.random()`.
 */

import type {
  AttemptHistoryEntry,
  DeliveryState,
  FailoverPolicy,
  ProviderCircuitReport,
  ProviderConfig,
  ResolvedCircuitBreakerPolicy,
  ResolvedRetryPolicy,
  SimulationEvent,
  SimulationRequest,
  SimulationResult,
  SimulationScenario,
} from "@/lib/simulation/types";
import {
  createCircuitBreakerState,
  resolveCircuitBreakerPolicy,
} from "@/lib/simulation/circuit-breaker";
import { getTerminalStatus } from "@/lib/simulation/delivery-state";
import {
  createProviderSkippedEvent,
  createSimulationCompletedEvent,
  createSimulationStartedEvent,
} from "@/lib/simulation/events";
import {
  createSeededRandomSource,
  DEFAULT_SIMULATION_SEED,
  type RandomSource,
} from "@/lib/simulation/random";
import { resolveRetryPolicy } from "@/lib/simulation/retry";
import { getEligibleProviders, orderProviders } from "@/lib/simulation/route";
import { createRunState } from "@/lib/simulation/steps";
import { SIMULATION_ENGINE_VERSION } from "@/lib/simulation/version";
import {
  SimulationConfigurationError,
  validateSimulationRequest,
} from "@/lib/simulation/validation";
import { runProviderAttempts, type RunContext } from "@/lib/simulation/provider-sequence";

const DEFAULT_POLICY: FailoverPolicy = "failover-after-definitive-failure";

export function simulateFailover(request: SimulationRequest): SimulationResult {
  const issues = validateSimulationRequest(request);
  if (issues.length > 0) {
    throw new SimulationConfigurationError(issues);
  }

  const policy = request.policy ?? DEFAULT_POLICY;
  const retryPolicy = resolveRetryPolicy(request.retryPolicy);
  const circuitPolicy = resolveCircuitBreakerPolicy(request.circuitBreakerPolicy);
  const randomSource = resolveRandomSource(request);
  const orderedProviders = orderProviders(request.providers);
  const eligibleProviders = getEligibleProviders(request.providers);
  const events: SimulationEvent[] = [];

  events.push(
    createSimulationStartedEvent({
      sequence: events.length + 1,
      seed: randomSource.seed,
      engineVersion: SIMULATION_ENGINE_VERSION,
      scenarioId: request.scenario.id,
      scenarioVersion: request.scenario.version,
      policy,
      eligibleProviderCount: eligibleProviders.length,
    }),
  );

  for (const provider of orderedProviders) {
    if (!provider.enabled) {
      events.push(
        createProviderSkippedEvent({
          sequence: events.length + 1,
          providerId: provider.id,
          providerName: provider.name,
          priority: provider.priority,
          reason: "disabled",
        }),
      );
    }
  }

  if (eligibleProviders.length === 0) {
    return createEmptyResult(
      request.scenario,
      policy,
      retryPolicy,
      circuitPolicy,
      randomSource.seed,
      events,
    );
  }

  return runSimulation(
    request.scenario,
    eligibleProviders,
    policy,
    retryPolicy,
    circuitPolicy,
    randomSource,
    events,
  );
}

function resolveRandomSource(request: SimulationRequest): RandomSource {
  if (request.randomSource) {
    return request.randomSource;
  }
  return createSeededRandomSource(request.seed ?? DEFAULT_SIMULATION_SEED);
}

function runSimulation(
  scenario: SimulationScenario,
  providers: readonly ProviderConfig[],
  policy: FailoverPolicy,
  retryPolicy: ResolvedRetryPolicy,
  circuitPolicy: ResolvedCircuitBreakerPolicy,
  randomSource: RandomSource,
  events: SimulationEvent[],
): SimulationResult {
  const context: RunContext = {
    policy,
    retryPolicy,
    circuitPolicy,
    randomSource,
    state: createRunState(randomSource),
    events,
    attempts: [],
    circuits: new Map(),
    providers,
  };

  for (const [index, provider] of providers.entries()) {
    const step = scenario.outcomes[index];
    if (!step) {
      throw new SimulationConfigurationError(["The selected scenario ran out of outcomes."]);
    }

    runProviderAttempts(provider, step, index === providers.length - 1, context);

    const lastAttempt = context.attempts.at(-1);
    if (lastAttempt?.providerId !== provider.id) {
      throw new SimulationConfigurationError([
        "A simulation must record every attempted provider.",
      ]);
    }
    if (lastAttempt.decision === "stop") {
      break;
    }
  }

  const finalAttempt = context.attempts.at(-1);
  if (!finalAttempt) {
    throw new SimulationConfigurationError(["A simulation must record at least one attempt."]);
  }

  const lastProvider = providers.at(-1);
  const exhaustedAllProviders =
    lastProvider !== undefined && finalAttempt.providerId === lastProvider.id;

  return createResult(
    scenario,
    policy,
    retryPolicy,
    circuitPolicy,
    randomSource.seed,
    context,
    finalAttempt,
    exhaustedAllProviders,
  );
}

function createEmptyResult(
  scenario: SimulationScenario,
  policy: FailoverPolicy,
  retryPolicy: ResolvedRetryPolicy,
  circuitPolicy: ResolvedCircuitBreakerPolicy,
  seed: number,
  events: SimulationEvent[],
): SimulationResult {
  const reason = "No enabled provider was eligible for a simulated attempt.";

  events.push(
    createSimulationCompletedEvent({
      sequence: events.length + 1,
      status: "no-eligible-providers",
      finalProviderId: null,
      reason,
    }),
  );

  return {
    status: "no-eligible-providers",
    scenarioId: scenario.id,
    scenarioVersion: scenario.version,
    engineVersion: SIMULATION_ENGINE_VERSION,
    policy,
    retryPolicy,
    circuitPolicy,
    circuits: [],
    seed,
    attempts: [],
    events,
    totalLatencyMs: 0,
    finalProviderId: null,
    reason,
  };
}

function createResult(
  scenario: SimulationScenario,
  policy: FailoverPolicy,
  retryPolicy: ResolvedRetryPolicy,
  circuitPolicy: ResolvedCircuitBreakerPolicy,
  seed: number,
  context: RunContext,
  finalAttempt: AttemptHistoryEntry,
  exhaustedAllProviders: boolean,
): SimulationResult {
  const reason = getTerminalReason(finalAttempt.deliveryState, exhaustedAllProviders);
  const status = getTerminalStatus(finalAttempt.deliveryState);

  context.events.push(
    createSimulationCompletedEvent({
      sequence: context.events.length + 1,
      status,
      finalProviderId: finalAttempt.providerId,
      reason,
    }),
  );

  return {
    status,
    scenarioId: scenario.id,
    scenarioVersion: scenario.version,
    engineVersion: SIMULATION_ENGINE_VERSION,
    policy,
    retryPolicy,
    circuitPolicy,
    circuits: createCircuitReports(context),
    seed,
    attempts: context.attempts,
    events: context.events,
    totalLatencyMs: sumLatency(context.attempts),
    finalProviderId: finalAttempt.providerId,
    reason,
  };
}

function createCircuitReports(context: RunContext): ProviderCircuitReport[] {
  return context.providers.map((provider) => {
    const state = context.circuits.get(provider.id) ?? createCircuitBreakerState();
    return {
      providerId: provider.id,
      providerName: provider.name,
      state: state.state,
      consecutiveFailures: state.consecutiveFailures,
      consecutiveSuccesses: state.consecutiveSuccesses,
    };
  });
}

function sumLatency(attempts: readonly AttemptHistoryEntry[]): number {
  return attempts.reduce((total, attempt) => total + (attempt.latencyMs ?? 0), 0);
}

function getTerminalReason(deliveryState: DeliveryState, exhaustedAllProviders: boolean): string {
  switch (deliveryState) {
    case "delivery-confirmed":
      return "The simulated delivery was confirmed, so no fallback was attempted.";
    case "provider-accepted":
      return "The simulated provider accepted the message but delivery was not confirmed, so the simulation ended without a confirmed delivery.";
    case "delivery-failed":
      return "The simulated provider accepted the message and its delivery then failed, so the simulation ended without a confirmed delivery.";
    case "rejected-before-acceptance":
      return exhaustedAllProviders
        ? "Every eligible provider definitively failed before simulated acceptance."
        : "The simulated provider definitively failed before acceptance, so the simulation ended without acceptance.";
    case "unknown":
      return "The simulated provider left acceptance unknown. The engine stopped to avoid a duplicate delivery.";
  }
}
