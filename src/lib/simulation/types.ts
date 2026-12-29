// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import type { ProviderCapability } from "@/lib/providers/types";
import type { RandomSource } from "@/lib/simulation/random";

export interface ProviderConfig {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  priority: number;
  capabilities: readonly ProviderCapability[];
  /** The simulated behavior of the provider. Required by behavior-resolved scenario steps. */
  behavior?: ProviderBehaviorProfile;
}

/** One failure category a provider produces, with its relative weight. */
export interface ProviderErrorWeight {
  category: FailureCategory;
  weight: number;
}

/**
 * The simulated behavior of a provider.
 *
 * The profile is what makes a run explore non-deterministic behavior: how reachable the provider
 * is, how often a reachable attempt succeeds, which failures it produces, how long it takes to
 * answer, and how much traffic it accepts.
 *
 * The engine resolves one attempt in a fixed order: the provider's quota and rate limit are
 * checked first, then reachability, then whether the attempt is accepted, and finally the
 * failure mix decides what an unsuccessful attempt looks like.
 */
export interface ProviderBehaviorProfile {
  /** How often the provider is reachable, from 0 to 1. */
  availability: number;
  /** How often a reachable attempt confirms the simulated delivery, from 0 to 1. */
  reliability: number;
  /**
   * The failures a reachable attempt produces when it does not confirm the delivery.
   *
   * The weights are relative to each other. The mix may not contain `none` or `unavailable`:
   * a confirmed delivery is modeled by `reliability` and an unreachable provider is modeled by
   * `availability`.
   */
  errorMix: readonly ProviderErrorWeight[];
  /** The simulated response time range in milliseconds. */
  latency: { minMs: number; maxMs: number };
  /** Requests allowed inside one window before the provider throttles. */
  rateLimit?: { limit: number; windowMs: number };
  /** Messages the provider may accept before its quota is exhausted. */
  quota?: { limit: number };
}

/** The concrete result a single provider attempt produced. */
export const ATTEMPT_OUTCOMES = [
  "rejected",
  "unavailable",
  "accepted",
  "delivered",
  "delivery-failed",
  "timeout",
  "ambiguous",
] as const;

export type AttemptOutcome = (typeof ATTEMPT_OUTCOMES)[number];

/**
 * Why a simulated attempt did not confirm a delivery.
 *
 * `none` means the attempt confirmed the simulated delivery. `accepted-unconfirmed` means the
 * provider took responsibility for the message but never confirmed the delivery, which is a
 * different and important state from a confirmed delivery.
 */
export const FAILURE_CATEGORIES = [
  "none",
  "network",
  "rate-limit",
  "provider-error",
  "unavailable",
  "delivery-failure",
  "quota-exhausted",
  "accepted-unconfirmed",
  "timeout",
  "unknown",
] as const;

export type FailureCategory = (typeof FAILURE_CATEGORIES)[number];

/**
 * Where a simulated message stands in the provider request lifecycle.
 *
 * The distinction between `provider-accepted` and `delivery-confirmed` is the core teaching point:
 * acceptance means the provider took responsibility for the message, while confirmed delivery means
 * the simulated downstream hand-off completed. Neither implies inbox placement.
 */
export const DELIVERY_STATES = [
  "rejected-before-acceptance",
  "provider-accepted",
  "delivery-confirmed",
  "delivery-failed",
  "unknown",
] as const;

export type DeliveryState = (typeof DELIVERY_STATES)[number];

export const FAILOVER_POLICIES = [
  "failover-after-definitive-failure",
  "stop-after-first-attempt",
] as const;

export type FailoverPolicy = (typeof FAILOVER_POLICIES)[number];

/**
 * How the engine may repeat an attempt on the same provider.
 *
 * A retry is only ever considered after a definitive, non-delivering outcome, with one explicit
 * exception: a provider that declares the `idempotency` capability can be asked again after an
 * ambiguous acceptance, because a repeated request with the same idempotency key cannot create a
 * second message. That exception is opt-in and never changes the failover rule.
 */
export interface RetryPolicy {
  /** How many extra attempts a provider may receive. Zero disables retries. */
  maxRetries?: number;
  /** The simulated wait before the next attempt of the same provider, in milliseconds. */
  backoffMs?: number;
  /** The maximum seeded jitter added to the backoff, in milliseconds. */
  jitterMs?: number;
  /**
   * Whether a provider that supports idempotency keys may be asked again after an ambiguous
   * acceptance. Defaults to false, so an ambiguous acceptance stops the route.
   */
  retryAmbiguousWithIdempotency?: boolean;
}

/** The retry policy with every default filled in, as recorded in a result. */
export interface ResolvedRetryPolicy {
  maxRetries: number;
  backoffMs: number;
  jitterMs: number;
  retryAmbiguousWithIdempotency: boolean;
}

/**
 * The state of a provider's circuit breaker.
 *
 * `closed` is the normal state, `open` means the provider is skipped, and `half-open` means the
 * engine may send one recovery probe.
 */
export const CIRCUIT_STATES = ["closed", "open", "half-open"] as const;

export type CircuitState = (typeof CIRCUIT_STATES)[number];

/**
 * When the engine stops trying a provider that keeps failing.
 *
 * The breaker is a routing aid, not a safety rule: an open circuit never turns an ambiguous result
 * into a safe failover, and a closed circuit never skips a provider the route still needs.
 */
export interface CircuitBreakerPolicy {
  /** How many consecutive unsuccessful attempts open the circuit. */
  failureThreshold?: number;
  /** How long the circuit stays open before a recovery probe, in simulated milliseconds. */
  recoveryTimeoutMs?: number;
  /** How many consecutive successful probes close the circuit again. */
  successThreshold?: number;
}

/** The circuit-breaker policy with every default filled in, as recorded in a result. */
export interface ResolvedCircuitBreakerPolicy {
  /** Whether the breaker takes part in the run at all. */
  enabled: boolean;
  failureThreshold: number;
  recoveryTimeoutMs: number;
  successThreshold: number;
}

/** The state of one provider's circuit breaker when a run ended. */
export interface ProviderCircuitReport {
  providerId: string;
  providerName: string;
  state: CircuitState;
  /** How many consecutive definitive failures the provider produced. */
  consecutiveFailures: number;
  /** How many consecutive successful interactions the provider produced. */
  consecutiveSuccesses: number;
}

export interface ScenarioOutcome {
  outcome: AttemptOutcome;
  failureCategory: FailureCategory;
  message: string;
  /**
   * How likely this outcome is relative to the alternatives. Defaults to 1.
   *
   * The weight only matters when a step has alternatives. A step without alternatives always
   * produces the same outcome.
   */
  weight?: number;
  /**
   * Alternative outcomes the seeded random source may select instead of this one.
   *
   * The scenario outcome itself always weighs 1 unless it declares its own weight, so a scenario
   * can describe a provider that usually rejects and occasionally times out.
   */
  alternatives?: readonly ScenarioOutcomeAlternative[];
}

export interface ScenarioOutcomeAlternative {
  outcome: AttemptOutcome;
  failureCategory: FailureCategory;
  message: string;
  weight: number;
}

export interface SimulationScenario {
  id: string;
  name: string;
  description: string;
  /** The scenario format version, so a recorded run stays interpretable. */
  version: string;
  outcomes: readonly ScenarioStep[];
}

/**
 * A scenario step.
 *
 * A pinned step states the outcome it produces. A behavior step leaves the outcome to the
 * provider's behavior profile, so the run exercises availability, reliability, latency, rate
 * limits, and quotas instead of a fixed script.
 */
export type ScenarioStep = ScenarioOutcome | BehaviorScenarioStep;

export interface BehaviorScenarioStep {
  resolve: "provider-behavior";
}

export interface SimulationRequest {
  providers: readonly ProviderConfig[];
  scenario: SimulationScenario;
  policy?: FailoverPolicy;
  /** The seed for the run. Mutually exclusive with `randomSource`. */
  seed?: number;
  /** An injected random source. Mutually exclusive with `seed`. */
  randomSource?: RandomSource;
  /** The retry policy. Without one, the engine attempts each provider exactly once. */
  retryPolicy?: RetryPolicy;
  /**
   * The circuit-breaker policy. Without one, the engine never stops trying a provider because of
   * earlier failures.
   */
  circuitBreakerPolicy?: CircuitBreakerPolicy;
}

/** What the engine does after an attempt. */
export const ATTEMPT_DECISIONS = ["stop", "continue", "retry"] as const;

export type AttemptDecision = (typeof ATTEMPT_DECISIONS)[number];

export interface AttemptHistoryEntry {
  attemptNumber: number;
  /** The attempt number within the provider, so a retry is visible as the second try. */
  providerAttemptNumber: number;
  providerId: string;
  providerName: string;
  priority: number;
  outcome: AttemptOutcome;
  failureCategory: FailureCategory;
  deliveryState: DeliveryState;
  message: string;
  decision: AttemptDecision;
  decisionReason: string;
  /** The simulated response time, or `null` when the run does not model latency. */
  latencyMs: number | null;
  /** The backoff the engine waited before this attempt, or `null` for a first attempt. */
  retryDelayMs: number | null;
  /**
   * Whether this attempt repeated an earlier attempt that could not create a duplicate because the
   * provider supports idempotency keys.
   */
  idempotencyProtected: boolean;
  /** The circuit-breaker state the attempt ran in. */
  circuitState: CircuitState;
}

export const SIMULATION_STATUSES = [
  "simulated-delivery-confirmed",
  "simulated-provider-accepted",
  "simulated-delivery-failed",
  "simulated-failure",
  "simulated-ambiguous",
  "no-eligible-providers",
] as const;

export type SimulationStatus = (typeof SIMULATION_STATUSES)[number];

/** Every event carries its position in the run so the record can be replayed in order. */
export interface SimulationEventBase {
  sequence: number;
}

export interface SimulationStartedEvent extends SimulationEventBase {
  type: "simulation-started";
  seed: number;
  engineVersion: string;
  scenarioId: string;
  scenarioVersion: string;
  policy: FailoverPolicy;
  eligibleProviderCount: number;
}

export interface ProviderSkippedEvent extends SimulationEventBase {
  type: "provider-skipped";
  providerId: string;
  providerName: string;
  priority: number;
  reason: "disabled";
}

export interface AttemptStartedEvent extends SimulationEventBase {
  type: "attempt-started";
  attemptNumber: number;
  providerAttemptNumber: number;
  providerId: string;
  providerName: string;
  priority: number;
  /** The circuit-breaker state the attempt ran in. */
  circuitState: CircuitState;
}

export interface AttemptCompletedEvent extends SimulationEventBase {
  type: "attempt-completed";
  attemptNumber: number;
  providerId: string;
  outcome: AttemptOutcome;
  failureCategory: FailureCategory;
  deliveryState: DeliveryState;
  /** Whether the outcome came from the scenario or from the seeded random source. */
  outcomeSource: "scenario" | "seeded" | "provider-behavior";
  /** The random draw that chose the outcome, or `null` when the scenario fixed it. */
  randomDraw: number | null;
  /** The simulated response time, or `null` when the run does not model latency. */
  latencyMs: number | null;
}

export interface FailoverDecisionEvent extends SimulationEventBase {
  type: "failover-decision";
  attemptNumber: number;
  providerId: string;
  decision: AttemptDecision;
  reason: string;
}

/** The engine scheduled another attempt on the same provider. */
export interface ProviderRetryScheduledEvent extends SimulationEventBase {
  type: "provider-retry-scheduled";
  /** The attempt that just finished. */
  attemptNumber: number;
  providerId: string;
  providerName: string;
  /** How many attempts this provider has received so far, including the one that just finished. */
  providerAttemptNumber: number;
  /** The simulated backoff plus jitter before the next attempt. */
  delayMs: number;
  /** Whether the repeat is protected by the provider's idempotency key. */
  idempotencyProtected: boolean;
  reason: string;
}

/** The circuit breaker of a provider changed state. */
export interface ProviderCircuitChangedEvent extends SimulationEventBase {
  type: "provider-circuit-changed";
  providerId: string;
  providerName: string;
  from: CircuitState;
  to: CircuitState;
  /** The consecutive failure count when the transition happened. */
  consecutiveFailures: number;
  reason: string;
}

export interface SimulationCompletedEvent extends SimulationEventBase {
  type: "simulation-completed";
  status: SimulationStatus;
  finalProviderId: string | null;
  reason: string;
}

export type SimulationEvent =
  | SimulationStartedEvent
  | ProviderSkippedEvent
  | AttemptStartedEvent
  | AttemptCompletedEvent
  | FailoverDecisionEvent
  | ProviderRetryScheduledEvent
  | ProviderCircuitChangedEvent
  | SimulationCompletedEvent;

export interface SimulationResult {
  status: SimulationStatus;
  scenarioId: string;
  scenarioVersion: string;
  engineVersion: string;
  policy: FailoverPolicy;
  /** The retry policy the run used, with every default filled in. */
  retryPolicy: ResolvedRetryPolicy;
  /** The circuit-breaker policy the run used, with every default filled in. */
  circuitPolicy: ResolvedCircuitBreakerPolicy;
  /** The state of each provider's circuit breaker when the run ended. */
  circuits: readonly ProviderCircuitReport[];
  /** The seed the run used, so the run can be reproduced. */
  seed: number;
  attempts: readonly AttemptHistoryEntry[];
  /** The ordered, reproducible record of everything the engine did. */
  events: readonly SimulationEvent[];
  /** The summed simulated response time of the run, in milliseconds. */
  totalLatencyMs: number;
  finalProviderId: string | null;
  reason: string;
}
