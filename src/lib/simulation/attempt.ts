// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * Builds the attempt record and the explanation for the decision it produced.
 *
 * The decision rule itself lives in `delivery-state.ts`; the retry rule lives in `retry.ts`. This
 * module only turns a delivery state and a decision into the record and the wording the user
 * reads.
 */

import type {
  AttemptDecision,
  AttemptHistoryEntry,
  CircuitState,
  DeliveryState,
  FailoverPolicy,
  ProviderConfig,
  ResolvedRetryPolicy,
  ScenarioOutcome,
} from "@/lib/simulation/types";
import { getDeliveryState, isFailoverSafe } from "@/lib/simulation/delivery-state";

export interface AttemptInput {
  attemptNumber: number;
  providerAttemptNumber: number;
  provider: ProviderConfig;
  outcome: ScenarioOutcome;
  decision: AttemptDecision;
  decisionReason: string;
  latencyMs: number | null;
  retryDelayMs: number | null;
  idempotencyProtected: boolean;
  /** The circuit-breaker state the attempt ran in. */
  circuitState: CircuitState;
}

export function createAttempt(input: AttemptInput): AttemptHistoryEntry {
  const deliveryState = getDeliveryState(input.outcome.outcome);

  return {
    attemptNumber: input.attemptNumber,
    providerAttemptNumber: input.providerAttemptNumber,
    providerId: input.provider.id,
    providerName: input.provider.name,
    priority: input.provider.priority,
    outcome: input.outcome.outcome,
    failureCategory: input.outcome.failureCategory,
    deliveryState,
    message: input.outcome.message,
    decision: input.decision,
    decisionReason: input.decisionReason,
    latencyMs: input.latencyMs,
    retryDelayMs: input.retryDelayMs,
    idempotencyProtected: input.idempotencyProtected,
    circuitState: input.circuitState,
  };
}

/** The inputs the wording of a decision depends on. */
export interface DecisionContext {
  deliveryState: DeliveryState;
  providerName: string;
  isLastProvider: boolean;
  failoverPolicy: FailoverPolicy;
  retryPolicy: ResolvedRetryPolicy;
  /** Whether the provider may receive another attempt after a definitive failure. */
  canRetry: boolean;
  /** Whether the provider may be asked again after an ambiguous acceptance. */
  canRetryAmbiguous: boolean;
  /** The delay the engine waits before the next attempt. */
  delayMs: number;
  /** The circuit-breaker state before the attempt ran. */
  circuitStateBefore: CircuitState;
  /** The circuit-breaker state after the attempt ran. */
  circuitStateAfter: CircuitState;
  /** How many consecutive definitive failures the provider produced. */
  circuitFailureCount: number;
}

export interface Decision {
  decision: AttemptDecision;
  reason: string;
}

/**
 * Decides what the engine does after an attempt.
 *
 * The failover rule is unchanged: the route only moves to another provider after a definitive,
 * non-delivering outcome. A retry repeats the same provider, and it either follows such an outcome
 * or an ambiguous acceptance that the provider's idempotency capability makes safe to ask about
 * again.
 */
export function decideNextStep(context: DecisionContext): Decision {
  switch (context.deliveryState) {
    case "delivery-confirmed":
      return {
        decision: "stop",
        reason:
          context.circuitStateBefore === "half-open"
            ? "Stopped after the simulated delivery was confirmed by a recovery probe; no fallback was attempted."
            : "Stopped after the simulated delivery was confirmed; no fallback was attempted.",
      };
    case "provider-accepted":
      return {
        decision: "stop",
        reason:
          "Stopped because the simulated provider accepted the message, but delivery was not confirmed; another attempt could duplicate it.",
      };
    case "delivery-failed":
      return {
        decision: "stop",
        reason:
          "Stopped because the simulated provider accepted the message and its delivery then failed; retrying could duplicate an accepted message.",
      };
    case "unknown":
      return decideAfterAmbiguousOutcome(context);
    case "rejected-before-acceptance":
      break;
  }

  if (context.failoverPolicy === "stop-after-first-attempt") {
    return {
      decision: "stop",
      reason: "Stopped because the selected failover policy allows only one attempt.",
    };
  }

  const circuitOpened = context.circuitStateAfter === "open";
  const wasRecoveryProbe = context.circuitStateBefore === "half-open";

  if (context.canRetry) {
    if (wasRecoveryProbe) {
      return {
        decision: "retry",
        reason: `The recovery probe failed, so the circuit for ${context.providerName} reopened. The engine waits ${context.delayMs} ms before the next recovery probe.`,
      };
    }
    if (circuitOpened) {
      return {
        decision: "retry",
        reason: `The simulated message was definitively rejected before acceptance. The circuit for ${context.providerName} opened after ${context.circuitFailureCount} consecutive failures, so the engine waits ${context.delayMs} ms and then sends a single recovery probe.`,
      };
    }
    return {
      decision: "retry",
      reason: `The simulated message was definitively rejected before acceptance, so asking ${context.providerName} again is safe. The engine waits ${context.delayMs} ms before the next attempt.`,
    };
  }

  if (wasRecoveryProbe) {
    return {
      decision: context.isLastProvider ? "stop" : "continue",
      reason: context.isLastProvider
        ? `The recovery probe failed, so the circuit for ${context.providerName} reopened, and this was the last eligible provider.`
        : `The recovery probe failed, so the circuit for ${context.providerName} reopened and the route stops retrying this provider.`,
    };
  }

  if (circuitOpened) {
    return {
      decision: context.isLastProvider ? "stop" : "continue",
      reason: context.isLastProvider
        ? `The simulated message was definitively rejected before acceptance. The circuit for ${context.providerName} opened after ${context.circuitFailureCount} consecutive failures, and this was the last eligible provider.`
        : `The simulated message was definitively rejected before acceptance. The circuit for ${context.providerName} opened after ${context.circuitFailureCount} consecutive failures, so the route stops retrying this provider.`,
    };
  }

  const retryLimitReached = context.retryPolicy.maxRetries > 0;
  if (context.isLastProvider) {
    return {
      decision: "stop",
      reason: retryLimitReached
        ? `The simulated message was definitively rejected before acceptance. The retry limit of ${context.retryPolicy.maxRetries} was reached, and this was the last eligible provider.`
        : "Stopped because this was the last eligible provider and it definitively failed before acceptance.",
    };
  }

  return {
    decision: "continue",
    reason: retryLimitReached
      ? `The simulated message was definitively rejected before acceptance. The retry limit of ${context.retryPolicy.maxRetries} was reached, so fallback to the next provider is safe.`
      : "The simulated message was definitively rejected before acceptance, so fallback to the next provider is safe.",
  };
}

function decideAfterAmbiguousOutcome(context: DecisionContext): Decision {
  if (context.canRetryAmbiguous) {
    return {
      decision: "retry",
      reason: `Simulated acceptance is unknown, but ${context.providerName} supports idempotency keys, so asking it again cannot create a second message. The engine waits ${context.delayMs} ms before the next attempt.`,
    };
  }

  if (!context.retryPolicy.retryAmbiguousWithIdempotency) {
    return {
      decision: "stop",
      reason:
        "Stopped because simulated acceptance is unknown; another attempt could duplicate delivery, and the selected retry policy does not allow an idempotency-protected retry.",
    };
  }

  return {
    decision: "stop",
    reason: `Stopped because simulated acceptance is unknown; another attempt could duplicate delivery, and ${context.providerName} does not support idempotency keys.`,
  };
}

/** Reports whether a delivery state allows the route to make another attempt at all. */
export function isRetryableState(deliveryState: DeliveryState): boolean {
  return isFailoverSafe(deliveryState);
}
