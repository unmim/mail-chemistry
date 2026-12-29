// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The circuit breaker: when the engine stops hammering a provider that keeps failing.
 *
 * The breaker is a routing aid, never a safety rule. It only ever reacts to definitive failures,
 * so it can never turn an ambiguous acceptance into a failover. Its states are:
 *
 * - `closed`: the provider is attempted normally.
 * - `open`: the provider produced too many consecutive failures, so the route stops retrying it.
 * - `half-open`: the cool-down elapsed, so the engine may send a single recovery probe.
 *
 * The state machine is pure and deterministic: it reads the attempt outcome and the simulated
 * clock, and it never draws from the random source.
 */

import type {
  CircuitBreakerPolicy,
  CircuitState,
  DeliveryState,
  ResolvedCircuitBreakerPolicy,
} from "@/lib/simulation/types";

export const DEFAULT_CIRCUIT_BREAKER_POLICY: ResolvedCircuitBreakerPolicy = {
  enabled: false,
  failureThreshold: 3,
  recoveryTimeoutMs: 30_000,
  successThreshold: 1,
};

export const MAX_FAILURE_THRESHOLD = 10;
export const MAX_SUCCESS_THRESHOLD = 5;
export const MAX_RECOVERY_TIMEOUT_MS = 3_600_000;

/** Fills in the defaults of a circuit-breaker policy. */
export function resolveCircuitBreakerPolicy(
  policy: CircuitBreakerPolicy | undefined,
): ResolvedCircuitBreakerPolicy {
  return {
    enabled: policy !== undefined,
    failureThreshold: policy?.failureThreshold ?? DEFAULT_CIRCUIT_BREAKER_POLICY.failureThreshold,
    recoveryTimeoutMs:
      policy?.recoveryTimeoutMs ?? DEFAULT_CIRCUIT_BREAKER_POLICY.recoveryTimeoutMs,
    successThreshold: policy?.successThreshold ?? DEFAULT_CIRCUIT_BREAKER_POLICY.successThreshold,
  };
}

/** The state one provider's breaker accumulates during a run. */
export interface CircuitBreakerState {
  state: CircuitState;
  /** How many consecutive definitive failures the provider produced. */
  consecutiveFailures: number;
  /** How many consecutive successful interactions the provider produced. */
  consecutiveSuccesses: number;
  /** When the circuit opened, in simulated milliseconds. */
  openedAtMs: number | null;
}

export function createCircuitBreakerState(): CircuitBreakerState {
  return { state: "closed", consecutiveFailures: 0, consecutiveSuccesses: 0, openedAtMs: null };
}

/**
 * How an attempt outcome counts for the breaker.
 *
 * Only a definitive failure opens the circuit. An unknown acceptance is neutral: the route stops
 * for it anyway, and it says nothing about the provider's health.
 */
export type CircuitOutcomeClass = "success" | "failure" | "neutral";

export function classifyCircuitOutcome(deliveryState: DeliveryState): CircuitOutcomeClass {
  switch (deliveryState) {
    case "delivery-confirmed":
    case "provider-accepted":
      return "success";
    case "rejected-before-acceptance":
    case "delivery-failed":
      return "failure";
    case "unknown":
      return "neutral";
  }
}

export interface CircuitTransition {
  /** The state after the transition. */
  state: CircuitBreakerState;
  /** Whether the state changed. */
  changed: boolean;
  from: CircuitState;
  to: CircuitState;
  /** The explanation of the transition. */
  reason: string;
}

/**
 * Records the outcome of an attempt in the breaker.
 *
 * A failure opens the circuit once the threshold is reached. A success closes a half-open circuit
 * once the success threshold is reached. An unknown outcome leaves a closed circuit alone and
 * reopens a half-open circuit, because an ambiguous probe is no evidence of recovery.
 */
export function recordCircuitOutcome(input: {
  state: CircuitBreakerState;
  outcomeClass: CircuitOutcomeClass;
  nowMs: number;
  policy: ResolvedCircuitBreakerPolicy;
}): CircuitTransition {
  const { state, outcomeClass, nowMs, policy } = input;

  if (!policy.enabled) {
    return unchanged(state, "The circuit breaker is not part of this run.");
  }

  if (state.state === "open") {
    return unchanged(state, "The circuit is open, so the provider is not attempted.");
  }

  if (outcomeClass === "failure") {
    return recordFailure(state, nowMs, policy);
  }

  if (outcomeClass === "success") {
    return recordSuccess(state, policy);
  }

  if (state.state === "half-open") {
    return {
      state: {
        state: "open",
        consecutiveFailures: state.consecutiveFailures,
        consecutiveSuccesses: 0,
        openedAtMs: nowMs,
      },
      changed: true,
      from: "half-open",
      to: "open",
      reason:
        "The recovery probe left the simulated outcome unknown, so the circuit reopened and the provider stays out of the rotation.",
    };
  }

  return unchanged(state);
}

/**
 * Reports whether the provider may be attempted again at the given time.
 *
 * A closed circuit always allows the attempt. An open circuit allows it only when the cool-down
 * has elapsed by then, and that attempt is a recovery probe. A half-open circuit has already used
 * its probe, so it allows nothing until it closes or reopens.
 */
export function permitsAttemptAt(input: {
  state: CircuitBreakerState;
  attemptAtMs: number;
  policy: ResolvedCircuitBreakerPolicy;
}): { permitted: boolean; isProbe: boolean } {
  const { state, attemptAtMs, policy } = input;

  if (!policy.enabled) {
    return { permitted: true, isProbe: false };
  }

  if (state.state === "closed") {
    return { permitted: true, isProbe: false };
  }

  if (state.state === "open" && attemptAtMs >= recoveryDeadline(state, policy)) {
    return { permitted: true, isProbe: true };
  }

  return { permitted: false, isProbe: false };
}

/**
 * Moves an open circuit to half-open when its cool-down has elapsed.
 *
 * The engine calls this right before an attempt, so the transition is recorded at the moment the
 * probe actually runs.
 */
export function beginProbeIfReady(input: {
  state: CircuitBreakerState;
  nowMs: number;
  policy: ResolvedCircuitBreakerPolicy;
}): CircuitTransition {
  const { state, nowMs, policy } = input;

  if (!policy.enabled || state.state !== "open") {
    return unchanged(state, "The circuit is not waiting for a recovery probe.");
  }

  if (nowMs < recoveryDeadline(state, policy)) {
    return unchanged(state, "The circuit's cool-down has not elapsed yet.");
  }

  return {
    state: { ...state, state: "half-open", consecutiveSuccesses: 0 },
    changed: true,
    from: "open",
    to: "half-open",
    reason:
      "The circuit's cool-down elapsed, so the engine may send one simulated recovery probe before the provider returns to the rotation.",
  };
}

/** The simulated time at which an open circuit may send a recovery probe. */
export function recoveryDeadline(
  state: CircuitBreakerState,
  policy: ResolvedCircuitBreakerPolicy,
): number {
  return (state.openedAtMs ?? 0) + policy.recoveryTimeoutMs;
}

function recordFailure(
  state: CircuitBreakerState,
  nowMs: number,
  policy: ResolvedCircuitBreakerPolicy,
): CircuitTransition {
  const consecutiveFailures = state.consecutiveFailures + 1;

  if (state.state === "half-open") {
    return {
      state: { state: "open", consecutiveFailures, consecutiveSuccesses: 0, openedAtMs: nowMs },
      changed: true,
      from: "half-open",
      to: "open",
      reason:
        "The recovery probe failed, so the circuit reopened and the provider stays out of the rotation.",
    };
  }

  if (consecutiveFailures < policy.failureThreshold) {
    return {
      state: { ...state, consecutiveFailures },
      changed: false,
      from: state.state,
      to: state.state,
      reason: `The circuit recorded ${consecutiveFailures} of ${policy.failureThreshold} consecutive failures.`,
    };
  }

  return {
    state: { state: "open", consecutiveFailures, consecutiveSuccesses: 0, openedAtMs: nowMs },
    changed: true,
    from: "closed",
    to: "open",
    reason: `The circuit opened after ${consecutiveFailures} consecutive failures, so the route stops retrying this provider.`,
  };
}

function recordSuccess(
  state: CircuitBreakerState,
  policy: ResolvedCircuitBreakerPolicy,
): CircuitTransition {
  const consecutiveSuccesses = state.consecutiveSuccesses + 1;

  if (state.state === "half-open" && consecutiveSuccesses >= policy.successThreshold) {
    return {
      state: { state: "closed", consecutiveFailures: 0, consecutiveSuccesses, openedAtMs: null },
      changed: true,
      from: "half-open",
      to: "closed",
      reason: `The recovery probe succeeded, so the circuit closed after ${consecutiveSuccesses} successful probe.`,
    };
  }

  return {
    state: { ...state, consecutiveFailures: 0, consecutiveSuccesses },
    changed: false,
    from: state.state,
    to: state.state,
    reason: "The simulated provider responded successfully, so the circuit stays closed.",
  };
}

function unchanged(state: CircuitBreakerState, reason?: string): CircuitTransition {
  return {
    state,
    changed: false,
    from: state.state,
    to: state.state,
    reason: reason ?? "The circuit breaker did not change state.",
  };
}
