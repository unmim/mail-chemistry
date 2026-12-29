// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The policies a challenge pins, in the shape the playground's controls use.
 *
 * The mapping lives here so the playground does not have to know how a challenge's policy shape
 * differs from the shape its controls hold. A challenge that pins no policy contributes no value,
 * so the controls keep the defaults they were reset to.
 */

import type { Challenge } from "@/lib/simulation/challenge";

/** The control values a challenge's policies describe. */
export interface ChallengePolicyValues {
  retryLimit?: number;
  backoffMs?: number;
  jitterMs?: number;
  retryAmbiguous?: boolean;
  failureThreshold?: number;
  recoveryTimeoutMs?: number;
  successThreshold?: number;
  circuitEnabled?: boolean;
}

/**
 * Reads the policies a challenge pins.
 *
 * The function never invents a value: a policy the challenge does not pin contributes nothing, and
 * the caller decides what an absent policy means.
 */
export function challengePolicyValues(challenge: Challenge): ChallengePolicyValues {
  const retry = challenge.retryPolicy;
  const circuit = challenge.circuitBreakerPolicy;

  return {
    ...(retry
      ? {
          retryLimit: retry.maxRetries,
          backoffMs: retry.backoffMs,
          jitterMs: retry.jitterMs,
          retryAmbiguous: retry.retryAmbiguousWithIdempotency,
        }
      : {}),
    ...(circuit
      ? {
          failureThreshold: circuit.failureThreshold,
          recoveryTimeoutMs: circuit.recoveryTimeoutMs,
          successThreshold: circuit.successThreshold,
          circuitEnabled: circuit.enabled,
        }
      : {}),
  };
}
