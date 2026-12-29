// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The retry policy: how many times a provider may be asked again, how long the engine waits, and
 * when a repeat is safe.
 *
 * The safety rule lives here. A retry normally follows only a definitive, non-delivering outcome.
 * The single exception is an explicit one: a provider that declares the `idempotency` capability
 * can be asked again after an ambiguous acceptance, because a repeated request with the same
 * idempotency key cannot create a second message. That exception never changes the failover rule,
 * which always requires a definitive non-acceptance.
 */

import type { RandomSource } from "@/lib/simulation/random";
import type { ResolvedRetryPolicy, RetryPolicy } from "@/lib/simulation/types";

export const DEFAULT_RETRY_POLICY: ResolvedRetryPolicy = {
  maxRetries: 0,
  backoffMs: 0,
  jitterMs: 0,
  retryAmbiguousWithIdempotency: false,
};

export const MAX_RETRIES = 5;
export const MAX_BACKOFF_MS = 300_000;

/** Fills in the defaults of a retry policy. */
export function resolveRetryPolicy(policy: RetryPolicy | undefined): ResolvedRetryPolicy {
  return {
    maxRetries: policy?.maxRetries ?? DEFAULT_RETRY_POLICY.maxRetries,
    backoffMs: policy?.backoffMs ?? DEFAULT_RETRY_POLICY.backoffMs,
    jitterMs: policy?.jitterMs ?? DEFAULT_RETRY_POLICY.jitterMs,
    retryAmbiguousWithIdempotency:
      policy?.retryAmbiguousWithIdempotency ?? DEFAULT_RETRY_POLICY.retryAmbiguousWithIdempotency,
  };
}

/** Reports whether the provider may receive another attempt. */
export function hasRetryBudget(policy: ResolvedRetryPolicy, retriesUsed: number): boolean {
  return retriesUsed < policy.maxRetries;
}

/**
 * Reports whether an ambiguous acceptance may be resolved by asking the provider again.
 *
 * The provider must declare the `idempotency` capability and the policy must opt in. Without both,
 * an ambiguous acceptance stops the route, because another attempt could duplicate the message.
 */
export function canRetryAmbiguousOutcome(input: {
  policy: ResolvedRetryPolicy;
  providerSupportsIdempotency: boolean;
  retriesUsed: number;
}): boolean {
  return (
    input.policy.retryAmbiguousWithIdempotency &&
    input.providerSupportsIdempotency &&
    hasRetryBudget(input.policy, input.retriesUsed)
  );
}

/**
 * Computes the simulated wait before the next attempt.
 *
 * The jitter is drawn from the injected random source, so the delay is part of the reproducible
 * record of a run. A policy without jitter does not consume a draw.
 */
export function resolveRetryDelay(policy: ResolvedRetryPolicy, randomSource: RandomSource): number {
  if (policy.jitterMs <= 0) {
    return policy.backoffMs;
  }
  const jitter = Math.floor(randomSource.next() * (policy.jitterMs + 1));
  return policy.backoffMs + jitter;
}
