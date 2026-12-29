// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The state of the playground's experiment controls.
 *
 * A numeric control holds the text the user typed, so a half-typed value is never lost, and the
 * last usable number, so the engine always receives a valid value. The hook owns both, the parsing
 * rules, and the defaults, which keeps the playground component focused on orchestration.
 */

import { useCallback, useState } from "react";
import {
  MAX_FAILURE_THRESHOLD,
  MAX_RECOVERY_TIMEOUT_MS,
  MAX_SUCCESS_THRESHOLD,
} from "@/lib/simulation/circuit-breaker";
import { DEFAULT_SIMULATION_SEED } from "@/lib/simulation/random";
import { MAX_BACKOFF_MS, MAX_RETRIES } from "@/lib/simulation/retry";
import {
  DEFAULT_CIRCUIT_FAILURE_THRESHOLD,
  DEFAULT_CIRCUIT_RECOVERY_TIMEOUT_MS,
  DEFAULT_CIRCUIT_SUCCESS_THRESHOLD,
  DEFAULT_RETRY_BACKOFF_MS,
  DEFAULT_RETRY_JITTER_MS,
  DEFAULT_RETRY_LIMIT,
  parseBoundedInteger,
  parseSeed,
  readExperimentInputs,
  type ExperimentControlNumbers,
  type ExperimentControlValues,
  type ExperimentInputs,
} from "@/features/playground/control-values";

export interface ExperimentControls {
  values: ExperimentControlValues;
  numbers: ExperimentControlNumbers;
  setSeedText: (text: string) => void;
  setRetryLimitText: (text: string) => void;
  setBackoffText: (text: string) => void;
  setJitterText: (text: string) => void;
  setRetryAmbiguous: (value: boolean) => void;
  setCircuitEnabled: (value: boolean) => void;
  setFailureThresholdText: (text: string) => void;
  setRecoveryTimeoutText: (text: string) => void;
  setSuccessThresholdText: (text: string) => void;
  /** Restores the controls from stored preferences. */
  restore: (
    stored: Partial<ExperimentControlNumbers> & {
      retryAmbiguous?: boolean;
      circuitEnabled?: boolean;
    },
  ) => void;
  /** Restores the seed control to a single value. */
  restoreSeed: (seed: number) => void;
  /** Resets the controls to their defaults. */
  reset: () => void;
  /** Restores the default retry and circuit-breaker settings, keeping the seed. */
  resetPolicies: () => void;
  /** Reads the current inputs, or explains why the controls cannot be used. */
  readInputs: () => { ok: true; inputs: ExperimentInputs } | { ok: false; message: string };
}

export function useExperimentControls(): ExperimentControls {
  const [seedText, setSeedText] = useState<string>(String(DEFAULT_SIMULATION_SEED));
  const [seed, setSeed] = useState<number>(DEFAULT_SIMULATION_SEED);
  const [retryLimitText, setRetryLimitText] = useState<string>(String(DEFAULT_RETRY_LIMIT));
  const [retryLimit, setRetryLimit] = useState<number>(DEFAULT_RETRY_LIMIT);
  const [backoffText, setBackoffText] = useState<string>(String(DEFAULT_RETRY_BACKOFF_MS));
  const [backoffMs, setBackoffMs] = useState<number>(DEFAULT_RETRY_BACKOFF_MS);
  const [jitterText, setJitterText] = useState<string>(String(DEFAULT_RETRY_JITTER_MS));
  const [jitterMs, setJitterMs] = useState<number>(DEFAULT_RETRY_JITTER_MS);
  const [retryAmbiguous, setRetryAmbiguous] = useState<boolean>(false);
  const [circuitEnabled, setCircuitEnabled] = useState<boolean>(false);
  const [failureThresholdText, setFailureThresholdText] = useState<string>(
    String(DEFAULT_CIRCUIT_FAILURE_THRESHOLD),
  );
  const [failureThreshold, setFailureThreshold] = useState<number>(
    DEFAULT_CIRCUIT_FAILURE_THRESHOLD,
  );
  const [recoveryTimeoutText, setRecoveryTimeoutText] = useState<string>(
    String(DEFAULT_CIRCUIT_RECOVERY_TIMEOUT_MS),
  );
  const [recoveryTimeoutMs, setRecoveryTimeoutMs] = useState<number>(
    DEFAULT_CIRCUIT_RECOVERY_TIMEOUT_MS,
  );
  const [successThresholdText, setSuccessThresholdText] = useState<string>(
    String(DEFAULT_CIRCUIT_SUCCESS_THRESHOLD),
  );
  const [successThreshold, setSuccessThreshold] = useState<number>(
    DEFAULT_CIRCUIT_SUCCESS_THRESHOLD,
  );

  function updateSeedText(nextText: string): void {
    setSeedText(nextText);
    const parsed = parseSeed(nextText);
    if (parsed !== null) {
      setSeed(parsed);
    }
  }

  function updateRetryLimitText(nextText: string): void {
    setRetryLimitText(nextText);
    const parsed = parseBoundedInteger(nextText, MAX_RETRIES);
    if (parsed !== null) {
      setRetryLimit(parsed);
    }
  }

  function updateBackoffText(nextText: string): void {
    setBackoffText(nextText);
    const parsed = parseBoundedInteger(nextText, MAX_BACKOFF_MS);
    if (parsed !== null) {
      setBackoffMs(parsed);
    }
  }

  function updateJitterText(nextText: string): void {
    setJitterText(nextText);
    const parsed = parseBoundedInteger(nextText, MAX_BACKOFF_MS);
    if (parsed !== null) {
      setJitterMs(parsed);
    }
  }

  function updateFailureThresholdText(nextText: string): void {
    setFailureThresholdText(nextText);
    const parsed = parseBoundedInteger(nextText, MAX_FAILURE_THRESHOLD);
    if (parsed !== null && parsed >= 1) {
      setFailureThreshold(parsed);
    }
  }

  function updateRecoveryTimeoutText(nextText: string): void {
    setRecoveryTimeoutText(nextText);
    const parsed = parseBoundedInteger(nextText, MAX_RECOVERY_TIMEOUT_MS);
    if (parsed !== null) {
      setRecoveryTimeoutMs(parsed);
    }
  }

  function updateSuccessThresholdText(nextText: string): void {
    setSuccessThresholdText(nextText);
    const parsed = parseBoundedInteger(nextText, MAX_SUCCESS_THRESHOLD);
    if (parsed !== null && parsed >= 1) {
      setSuccessThreshold(parsed);
    }
  }

  function restore(
    stored: Partial<ExperimentControlNumbers> & {
      retryAmbiguous?: boolean;
      circuitEnabled?: boolean;
    },
  ): void {
    if (stored.seed !== undefined) {
      setSeed(stored.seed);
      setSeedText(String(stored.seed));
    }
    if (stored.retryLimit !== undefined) {
      setRetryLimit(stored.retryLimit);
      setRetryLimitText(String(stored.retryLimit));
    }
    if (stored.backoffMs !== undefined) {
      setBackoffMs(stored.backoffMs);
      setBackoffText(String(stored.backoffMs));
    }
    if (stored.jitterMs !== undefined) {
      setJitterMs(stored.jitterMs);
      setJitterText(String(stored.jitterMs));
    }
    if (stored.failureThreshold !== undefined) {
      setFailureThreshold(stored.failureThreshold);
      setFailureThresholdText(String(stored.failureThreshold));
    }
    if (stored.recoveryTimeoutMs !== undefined) {
      setRecoveryTimeoutMs(stored.recoveryTimeoutMs);
      setRecoveryTimeoutText(String(stored.recoveryTimeoutMs));
    }
    if (stored.successThreshold !== undefined) {
      setSuccessThreshold(stored.successThreshold);
      setSuccessThresholdText(String(stored.successThreshold));
    }
    if (stored.retryAmbiguous !== undefined) {
      setRetryAmbiguous(stored.retryAmbiguous);
    }
    if (stored.circuitEnabled !== undefined) {
      setCircuitEnabled(stored.circuitEnabled);
    }
  }

  function reset(): void {
    setSeed(DEFAULT_SIMULATION_SEED);
    setSeedText(String(DEFAULT_SIMULATION_SEED));
    resetPolicies();
  }

  function restoreSeed(seed: number): void {
    setSeed(seed);
    setSeedText(String(seed));
  }

  function resetPolicies(): void {
    setRetryLimit(DEFAULT_RETRY_LIMIT);
    setRetryLimitText(String(DEFAULT_RETRY_LIMIT));
    setBackoffMs(DEFAULT_RETRY_BACKOFF_MS);
    setBackoffText(String(DEFAULT_RETRY_BACKOFF_MS));
    setJitterMs(DEFAULT_RETRY_JITTER_MS);
    setJitterText(String(DEFAULT_RETRY_JITTER_MS));
    setRetryAmbiguous(false);
    setCircuitEnabled(false);
    setFailureThreshold(DEFAULT_CIRCUIT_FAILURE_THRESHOLD);
    setFailureThresholdText(String(DEFAULT_CIRCUIT_FAILURE_THRESHOLD));
    setRecoveryTimeoutMs(DEFAULT_CIRCUIT_RECOVERY_TIMEOUT_MS);
    setRecoveryTimeoutText(String(DEFAULT_CIRCUIT_RECOVERY_TIMEOUT_MS));
    setSuccessThreshold(DEFAULT_CIRCUIT_SUCCESS_THRESHOLD);
    setSuccessThresholdText(String(DEFAULT_CIRCUIT_SUCCESS_THRESHOLD));
  }

  const restoreControls = useCallback(restore, []);
  const restoreSeedControl = useCallback(restoreSeed, []);
  const resetControls = useCallback(reset, []);
  const resetPolicyControls = useCallback(resetPolicies, []);

  const values: ExperimentControlValues = {
    seedText,
    retryLimitText,
    backoffText,
    jitterText,
    retryAmbiguous,
    circuitEnabled,
    failureThresholdText,
    recoveryTimeoutText,
    successThresholdText,
  };

  return {
    values,
    numbers: {
      seed,
      retryLimit,
      backoffMs,
      jitterMs,
      failureThreshold,
      recoveryTimeoutMs,
      successThreshold,
    },
    setSeedText: updateSeedText,
    setRetryLimitText: updateRetryLimitText,
    setBackoffText: updateBackoffText,
    setJitterText: updateJitterText,
    setRetryAmbiguous,
    setCircuitEnabled,
    setFailureThresholdText: updateFailureThresholdText,
    setRecoveryTimeoutText: updateRecoveryTimeoutText,
    setSuccessThresholdText: updateSuccessThresholdText,
    restore: restoreControls,
    restoreSeed: restoreSeedControl,
    reset: resetControls,
    resetPolicies: resetPolicyControls,
    readInputs: () => readExperimentInputs(values),
  };
}
