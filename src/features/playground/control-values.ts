// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The parsing and defaults of the playground's numeric controls.
 *
 * A control may hold a value the engine cannot use yet, for example while the value is being typed.
 * The parser returns `null` for such a value, and the playground keeps the last usable value until
 * the control becomes valid again.
 */

import {
  MAX_FAILURE_THRESHOLD,
  MAX_RECOVERY_TIMEOUT_MS,
  MAX_SUCCESS_THRESHOLD,
} from "@/lib/simulation/circuit-breaker";
import { isValidSimulationSeed, MAX_SIMULATION_SEED } from "@/lib/simulation/random";
import { MAX_BACKOFF_MS, MAX_RETRIES } from "@/lib/simulation/retry";
import type { CircuitBreakerPolicy, ResolvedRetryPolicy } from "@/lib/simulation/types";

export const DEFAULT_RETRY_LIMIT = 0;
export const DEFAULT_RETRY_BACKOFF_MS = 500;
export const DEFAULT_RETRY_JITTER_MS = 250;
export const DEFAULT_CIRCUIT_FAILURE_THRESHOLD = 3;
export const DEFAULT_CIRCUIT_RECOVERY_TIMEOUT_MS = 30_000;
export const DEFAULT_CIRCUIT_SUCCESS_THRESHOLD = 1;

/** What the controls show. */
export interface ExperimentControlValues {
  seedText: string;
  retryLimitText: string;
  backoffText: string;
  jitterText: string;
  retryAmbiguous: boolean;
  circuitEnabled: boolean;
  failureThresholdText: string;
  recoveryTimeoutText: string;
  successThresholdText: string;
}

/** The last usable number of every numeric control, used for the stored preferences. */
export interface ExperimentControlNumbers {
  seed: number;
  retryLimit: number;
  backoffMs: number;
  jitterMs: number;
  failureThreshold: number;
  recoveryTimeoutMs: number;
  successThreshold: number;
}

/** The inputs of one simulation run. */
export interface ExperimentInputs {
  seed: number;
  retryPolicy: ResolvedRetryPolicy;
  circuitBreakerPolicy?: CircuitBreakerPolicy;
}

export function parseSeed(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  return isValidSimulationSeed(value) ? value : null;
}

export function parseBoundedInteger(text: string, maximum: number): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  return Number.isInteger(value) && value >= 0 && value <= maximum ? value : null;
}

/**
 * Reads the inputs of a run from the control values.
 *
 * The function either returns the inputs the engine can use, or the message that explains why the
 * controls cannot be used yet. It never substitutes a safe-looking value for an invalid one.
 */
export function readExperimentInputs(
  values: ExperimentControlValues,
): { ok: true; inputs: ExperimentInputs } | { ok: false; message: string } {
  const seed = parseSeed(values.seedText);
  if (seed === null) {
    return { ok: false, message: `Enter a simulation seed between 0 and ${MAX_SIMULATION_SEED}.` };
  }

  const retryLimit = parseBoundedInteger(values.retryLimitText, MAX_RETRIES);
  if (retryLimit === null) {
    return { ok: false, message: `Enter a retry limit between 0 and ${MAX_RETRIES}.` };
  }

  const backoffMs = parseBoundedInteger(values.backoffText, MAX_BACKOFF_MS);
  if (backoffMs === null) {
    return {
      ok: false,
      message: `Enter a retry backoff between 0 and ${MAX_BACKOFF_MS} milliseconds.`,
    };
  }

  const jitterMs = parseBoundedInteger(values.jitterText, MAX_BACKOFF_MS);
  if (jitterMs === null) {
    return {
      ok: false,
      message: `Enter a retry jitter between 0 and ${MAX_BACKOFF_MS} milliseconds.`,
    };
  }

  const failureThreshold = parseBoundedInteger(values.failureThresholdText, MAX_FAILURE_THRESHOLD);
  if (failureThreshold === null || failureThreshold < 1) {
    return {
      ok: false,
      message: `Enter a circuit failure threshold between 1 and ${MAX_FAILURE_THRESHOLD}.`,
    };
  }

  const recoveryTimeoutMs = parseBoundedInteger(
    values.recoveryTimeoutText,
    MAX_RECOVERY_TIMEOUT_MS,
  );
  if (recoveryTimeoutMs === null) {
    return {
      ok: false,
      message: `Enter a circuit recovery timeout between 0 and ${MAX_RECOVERY_TIMEOUT_MS} milliseconds.`,
    };
  }

  const successThreshold = parseBoundedInteger(values.successThresholdText, MAX_SUCCESS_THRESHOLD);
  if (successThreshold === null || successThreshold < 1) {
    return {
      ok: false,
      message: `Enter a circuit success threshold between 1 and ${MAX_SUCCESS_THRESHOLD}.`,
    };
  }

  return {
    ok: true,
    inputs: {
      seed,
      retryPolicy: {
        maxRetries: retryLimit,
        backoffMs,
        jitterMs,
        retryAmbiguousWithIdempotency: values.retryAmbiguous,
      },
      ...(values.circuitEnabled
        ? {
            circuitBreakerPolicy: {
              failureThreshold,
              recoveryTimeoutMs,
              successThreshold,
            },
          }
        : {}),
    },
  };
}
