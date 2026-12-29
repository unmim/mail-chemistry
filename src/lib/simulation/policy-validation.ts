// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The limits of the retry and circuit-breaker policies.
 *
 * The checks live in their own module so the engine's request validation and a challenge's
 * authoring rules enforce exactly the same limits. A policy that passes here can never make the
 * engine produce an invalid result.
 */

import {
  MAX_FAILURE_THRESHOLD,
  MAX_RECOVERY_TIMEOUT_MS,
  MAX_SUCCESS_THRESHOLD,
} from "@/lib/simulation/circuit-breaker";
import { MAX_BACKOFF_MS, MAX_RETRIES } from "@/lib/simulation/retry";
import type { CircuitBreakerPolicy, RetryPolicy } from "@/lib/simulation/types";

/**
 * Checks a retry policy against the engine's limits.
 *
 * The function returns every problem it finds. An empty list means the policy is usable.
 */
export function validateRetryPolicyValues(policy: RetryPolicy | undefined): string[] {
  const issues: string[] = [];

  if (!policy) {
    return issues;
  }

  if (
    policy.maxRetries !== undefined &&
    (!Number.isInteger(policy.maxRetries) ||
      policy.maxRetries < 0 ||
      policy.maxRetries > MAX_RETRIES)
  ) {
    issues.push(`The retry limit must be an integer from 0 to ${MAX_RETRIES}.`);
  }
  if (policy.backoffMs !== undefined && !isRetryDuration(policy.backoffMs)) {
    issues.push(
      `The retry backoff must be a whole number of milliseconds up to ${MAX_BACKOFF_MS}.`,
    );
  }
  if (policy.jitterMs !== undefined && !isRetryDuration(policy.jitterMs)) {
    issues.push(`The retry jitter must be a whole number of milliseconds up to ${MAX_BACKOFF_MS}.`);
  }
  if (
    policy.retryAmbiguousWithIdempotency !== undefined &&
    typeof policy.retryAmbiguousWithIdempotency !== "boolean"
  ) {
    issues.push("The idempotency-protected retry setting must be true or false.");
  }

  return issues;
}

/**
 * Checks a circuit-breaker policy against the engine's limits.
 *
 * The function returns every problem it finds. An empty list means the policy is usable.
 */
export function validateCircuitBreakerPolicyValues(
  policy: CircuitBreakerPolicy | undefined,
): string[] {
  const issues: string[] = [];

  if (!policy) {
    return issues;
  }

  if (
    policy.failureThreshold !== undefined &&
    (!Number.isInteger(policy.failureThreshold) ||
      policy.failureThreshold < 1 ||
      policy.failureThreshold > MAX_FAILURE_THRESHOLD)
  ) {
    issues.push(
      `The circuit failure threshold must be an integer from 1 to ${MAX_FAILURE_THRESHOLD}.`,
    );
  }
  if (
    policy.successThreshold !== undefined &&
    (!Number.isInteger(policy.successThreshold) ||
      policy.successThreshold < 1 ||
      policy.successThreshold > MAX_SUCCESS_THRESHOLD)
  ) {
    issues.push(
      `The circuit success threshold must be an integer from 1 to ${MAX_SUCCESS_THRESHOLD}.`,
    );
  }
  if (
    policy.recoveryTimeoutMs !== undefined &&
    (!Number.isInteger(policy.recoveryTimeoutMs) ||
      policy.recoveryTimeoutMs < 0 ||
      policy.recoveryTimeoutMs > MAX_RECOVERY_TIMEOUT_MS)
  ) {
    issues.push(
      `The circuit recovery timeout must be a whole number of milliseconds up to ${MAX_RECOVERY_TIMEOUT_MS}.`,
    );
  }

  return issues;
}

/** Whether a retry duration is a whole number of milliseconds the engine accepts. */
function isRetryDuration(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_BACKOFF_MS;
}
