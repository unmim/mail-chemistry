// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The attempt sequence of one provider.
 *
 * The sequence repeats the provider while the retry policy allows it and the circuit breaker does
 * not object. The failover rule is untouched: the route only moves on after a definitive,
 * non-delivering outcome, and an ambiguous acceptance always stops the route.
 */

import type {
  AttemptHistoryEntry,
  FailoverPolicy,
  ProviderConfig,
  ResolvedCircuitBreakerPolicy,
  ResolvedRetryPolicy,
  ScenarioStep,
  SimulationEvent,
} from "@/lib/simulation/types";
import { createAttempt, decideNextStep } from "@/lib/simulation/attempt";
import {
  beginProbeIfReady,
  classifyCircuitOutcome,
  createCircuitBreakerState,
  permitsAttemptAt,
  recordCircuitOutcome,
  type CircuitBreakerState,
} from "@/lib/simulation/circuit-breaker";
import { getDeliveryState } from "@/lib/simulation/delivery-state";
import {
  createAttemptCompletedEvent,
  createAttemptStartedEvent,
  createFailoverDecisionEvent,
  createProviderCircuitChangedEvent,
  createProviderRetryScheduledEvent,
} from "@/lib/simulation/events";
import type { RandomSource } from "@/lib/simulation/random";
import {
  canRetryAmbiguousOutcome,
  hasRetryBudget,
  resolveRetryDelay,
} from "@/lib/simulation/retry";
import { resolveScenarioStep, type SimulationRunState } from "@/lib/simulation/steps";

/** The mutable state one run accumulates while it moves through the providers. */
export interface RunContext {
  policy: FailoverPolicy;
  retryPolicy: ResolvedRetryPolicy;
  circuitPolicy: ResolvedCircuitBreakerPolicy;
  randomSource: RandomSource;
  state: SimulationRunState;
  events: SimulationEvent[];
  attempts: AttemptHistoryEntry[];
  circuits: Map<string, CircuitBreakerState>;
  providers: readonly ProviderConfig[];
}

/**
 * Runs the attempt sequence of one provider.
 *
 * The sequence ends when the provider confirmed the delivery, when the route stopped for safety, or
 * when the provider definitively failed and the route moves on.
 */
export function runProviderAttempts(
  provider: ProviderConfig,
  step: ScenarioStep,
  isLastProvider: boolean,
  context: RunContext,
): void {
  const breaker = context.circuits.get(provider.id) ?? createCircuitBreakerState();
  context.circuits.set(provider.id, breaker);
  let breakerState = breaker;

  let providerAttemptNumber = 0;
  let retriesUsed = 0;
  let retryDelayMs: number | null = null;
  let idempotencyProtected = false;

  for (;;) {
    const probe = beginProbeIfReady({
      state: breakerState,
      nowMs: context.state.nowMs,
      policy: context.circuitPolicy,
    });
    breakerState = probe.state;
    if (probe.changed) {
      context.circuits.set(provider.id, breakerState);
      recordCircuitChange(context, provider, probe.from, probe.to, breakerState, probe.reason);
    }
    const circuitStateBefore = breakerState.state;

    providerAttemptNumber += 1;
    const attemptNumber = context.attempts.length + 1;

    context.events.push(
      createAttemptStartedEvent({
        sequence: context.events.length + 1,
        attemptNumber,
        providerAttemptNumber,
        providerId: provider.id,
        providerName: provider.name,
        priority: provider.priority,
        circuitState: circuitStateBefore,
      }),
    );

    const selection = resolveScenarioStep(step, provider, context.state);
    const deliveryState = getDeliveryState(selection.outcome.outcome);
    const delayMs = resolveRetryDelay(context.retryPolicy, context.randomSource);

    const transition = recordCircuitOutcome({
      state: breakerState,
      outcomeClass: classifyCircuitOutcome(deliveryState),
      nowMs: context.state.nowMs,
      policy: context.circuitPolicy,
    });
    breakerState = transition.state;
    if (transition.changed) {
      context.circuits.set(provider.id, breakerState);
      recordCircuitChange(
        context,
        provider,
        transition.from,
        transition.to,
        breakerState,
        transition.reason,
      );
    }
    const circuitStateAfter = breakerState.state;

    const canRetry = computeCanRetry(context, provider, delayMs, retriesUsed);
    const canRetryAmbiguous =
      canRetry &&
      canRetryAmbiguousOutcome({
        policy: context.retryPolicy,
        providerSupportsIdempotency: provider.capabilities.includes("idempotency"),
        retriesUsed,
      });

    const decision = decideNextStep({
      deliveryState,
      providerName: provider.name,
      isLastProvider,
      failoverPolicy: context.policy,
      retryPolicy: context.retryPolicy,
      canRetry,
      canRetryAmbiguous,
      delayMs,
      circuitStateBefore,
      circuitStateAfter,
      circuitFailureCount: breakerState.consecutiveFailures,
    });

    const attempt = createAttempt({
      attemptNumber,
      providerAttemptNumber,
      provider,
      outcome: selection.outcome,
      decision: decision.decision,
      decisionReason: decision.reason,
      latencyMs: selection.latencyMs,
      retryDelayMs,
      idempotencyProtected,
      circuitState: circuitStateBefore,
    });
    context.attempts.push(attempt);

    context.events.push(
      createAttemptCompletedEvent({
        sequence: context.events.length + 1,
        attemptNumber,
        providerId: provider.id,
        outcome: attempt.outcome,
        failureCategory: attempt.failureCategory,
        deliveryState: attempt.deliveryState,
        outcomeSource: selection.source,
        randomDraw: selection.draw,
        latencyMs: attempt.latencyMs,
      }),
    );

    context.events.push(
      createFailoverDecisionEvent({
        sequence: context.events.length + 1,
        attemptNumber,
        providerId: provider.id,
        decision: attempt.decision,
        reason: attempt.decisionReason,
      }),
    );

    if (decision.decision !== "retry") {
      return;
    }

    retriesUsed += 1;
    retryDelayMs = delayMs;
    idempotencyProtected = deliveryState === "unknown";
    context.state.nowMs += delayMs;

    context.events.push(
      createProviderRetryScheduledEvent({
        sequence: context.events.length + 1,
        attemptNumber,
        providerId: provider.id,
        providerName: provider.name,
        providerAttemptNumber,
        delayMs,
        idempotencyProtected,
        reason: decision.reason,
      }),
    );
  }
}

/**
 * Reports whether the provider may receive another attempt.
 *
 * The retry policy owns the budget and the failover policy owns the "only one attempt" rule. The
 * circuit breaker owns the last word: an open circuit only allows a probe once its cool-down has
 * elapsed.
 */
function computeCanRetry(
  context: RunContext,
  provider: ProviderConfig,
  delayMs: number,
  retriesUsed: number,
): boolean {
  if (context.policy === "stop-after-first-attempt") {
    return false;
  }
  if (!hasRetryBudget(context.retryPolicy, retriesUsed)) {
    return false;
  }

  const breaker = context.circuits.get(provider.id);
  if (!breaker) {
    return true;
  }

  return permitsAttemptAt({
    state: breaker,
    attemptAtMs: context.state.nowMs + delayMs,
    policy: context.circuitPolicy,
  }).permitted;
}

function recordCircuitChange(
  context: RunContext,
  provider: ProviderConfig,
  from: CircuitBreakerState["state"],
  to: CircuitBreakerState["state"],
  state: CircuitBreakerState,
  reason: string,
): void {
  context.events.push(
    createProviderCircuitChangedEvent({
      sequence: context.events.length + 1,
      providerId: provider.id,
      providerName: provider.name,
      from,
      to,
      consecutiveFailures: state.consecutiveFailures,
      reason,
    }),
  );
}
