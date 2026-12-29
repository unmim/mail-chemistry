// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { SIMULATED_PROVIDERS } from "@/lib/providers/catalog";
import { isSimulationScenarioId } from "@/lib/simulation/scenarios";
import { isValidSimulationSeed } from "@/lib/simulation/random";
import {
  MAX_FAILURE_THRESHOLD,
  MAX_RECOVERY_TIMEOUT_MS,
  MAX_SUCCESS_THRESHOLD,
} from "@/lib/simulation/circuit-breaker";
import { MAX_BACKOFF_MS, MAX_RETRIES } from "@/lib/simulation/retry";
import type { ProviderBehaviorProfile } from "@/lib/simulation/types";
import { parseStoredBehavior } from "@/lib/storage/stored-behavior";

export const PREFERENCES_STORAGE_KEY = "mail-chemistry.preferences.v1";
const MAX_PREFERENCES_LENGTH = 16_384;

export interface StoredProviderPreference {
  id: string;
  enabled: boolean;
  priority: number;
  /** The edited behavior profile. Absent when the browser stored no valid profile. */
  behavior?: ProviderBehaviorProfile;
}

export interface PlaygroundPreferences {
  version: 1;
  scenarioId: string;
  /** The simulation seed to restore. Absent when the browser stored no valid seed. */
  seed?: number;
  /** How many extra attempts a provider may receive. Absent when the browser stored no valid value. */
  retryLimit?: number;
  /** The simulated backoff before a retry, in milliseconds. */
  retryBackoffMs?: number;
  /** The maximum jitter added to the backoff, in milliseconds. */
  retryJitterMs?: number;
  /** Whether an idempotency-protected retry after an ambiguous result is allowed. */
  retryAmbiguousWithIdempotency?: boolean;
  /** Whether the circuit breaker takes part in the run. */
  circuitBreakerEnabled?: boolean;
  /** How many consecutive failures open a provider's circuit. */
  circuitFailureThreshold?: number;
  /** How long a circuit stays open before a recovery probe, in milliseconds. */
  circuitRecoveryTimeoutMs?: number;
  /** How many successful probes close a circuit again. */
  circuitSuccessThreshold?: number;
  /** Whether the advanced controls are shown. Absent when the browser stored no valid value. */
  advancedMode?: boolean;
  providers: readonly StoredProviderPreference[];
}

export function parsePreferences(raw: string): PlaygroundPreferences | null {
  if (raw.length === 0 || raw.length > MAX_PREFERENCES_LENGTH) {
    return null;
  }

  try {
    const value: unknown = JSON.parse(raw);
    if (!isPreferenceRecord(value)) {
      return null;
    }
    if (value.version !== 1 || !isSimulationScenarioId(value.scenarioId)) {
      return null;
    }
    if (!Array.isArray(value.providers) || value.providers.length !== SIMULATED_PROVIDERS.length) {
      return null;
    }

    const providers: StoredProviderPreference[] = [];
    const ids = new Set<string>();
    const priorities = new Set<number>();

    for (const provider of value.providers) {
      if (!isProviderPreference(provider) || !isKnownProvider(provider.id)) {
        return null;
      }
      if (ids.has(provider.id) || priorities.has(provider.priority)) {
        return null;
      }
      ids.add(provider.id);
      priorities.add(provider.priority);
      // An unusable behavior profile is dropped instead of the whole record: the profile only
      // changes how a simulated provider behaves, so the remaining preferences are still safe.
      const behavior = parseStoredBehavior(provider.behavior);
      providers.push({
        id: provider.id,
        enabled: provider.enabled,
        priority: provider.priority,
        ...(behavior === undefined ? {} : { behavior }),
      });
    }

    if (ids.size !== SIMULATED_PROVIDERS.length) {
      return null;
    }

    // An unusable seed is dropped instead of the whole record: the seed only selects between
    // simulated outcomes, so the remaining preferences are still safe to restore.
    const seed =
      typeof value.seed === "number" && isValidSimulationSeed(value.seed) ? value.seed : undefined;
    const retryLimit =
      typeof value.retryLimit === "number" &&
      Number.isInteger(value.retryLimit) &&
      value.retryLimit >= 0 &&
      value.retryLimit <= MAX_RETRIES
        ? value.retryLimit
        : undefined;
    const retryBackoffMs = isRetryDuration(value.retryBackoffMs) ? value.retryBackoffMs : undefined;
    const retryJitterMs = isRetryDuration(value.retryJitterMs) ? value.retryJitterMs : undefined;
    const retryAmbiguousWithIdempotency =
      typeof value.retryAmbiguousWithIdempotency === "boolean"
        ? value.retryAmbiguousWithIdempotency
        : undefined;
    const circuitBreakerEnabled =
      typeof value.circuitBreakerEnabled === "boolean" ? value.circuitBreakerEnabled : undefined;
    const circuitFailureThreshold = isBoundedInteger(
      value.circuitFailureThreshold,
      1,
      MAX_FAILURE_THRESHOLD,
    )
      ? value.circuitFailureThreshold
      : undefined;
    const circuitRecoveryTimeoutMs = isBoundedInteger(
      value.circuitRecoveryTimeoutMs,
      0,
      MAX_RECOVERY_TIMEOUT_MS,
    )
      ? value.circuitRecoveryTimeoutMs
      : undefined;
    const circuitSuccessThreshold = isBoundedInteger(
      value.circuitSuccessThreshold,
      1,
      MAX_SUCCESS_THRESHOLD,
    )
      ? value.circuitSuccessThreshold
      : undefined;
    const advancedMode = typeof value.advancedMode === "boolean" ? value.advancedMode : undefined;

    return {
      version: 1,
      scenarioId: value.scenarioId,
      ...(seed === undefined ? {} : { seed }),
      ...(retryLimit === undefined ? {} : { retryLimit }),
      ...(retryBackoffMs === undefined ? {} : { retryBackoffMs }),
      ...(retryJitterMs === undefined ? {} : { retryJitterMs }),
      ...(retryAmbiguousWithIdempotency === undefined ? {} : { retryAmbiguousWithIdempotency }),
      ...(circuitBreakerEnabled === undefined ? {} : { circuitBreakerEnabled }),
      ...(circuitFailureThreshold === undefined ? {} : { circuitFailureThreshold }),
      ...(circuitRecoveryTimeoutMs === undefined ? {} : { circuitRecoveryTimeoutMs }),
      ...(circuitSuccessThreshold === undefined ? {} : { circuitSuccessThreshold }),
      ...(advancedMode === undefined ? {} : { advancedMode }),
      providers,
    };
  } catch {
    return null;
  }
}

export function readPreferences(storage: Storage): PlaygroundPreferences | null {
  try {
    const raw = storage.getItem(PREFERENCES_STORAGE_KEY);
    return raw === null ? null : parsePreferences(raw);
  } catch {
    return null;
  }
}

export function writePreferences(storage: Storage, preferences: PlaygroundPreferences): boolean {
  try {
    storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}

export function clearPreferences(storage: Storage): boolean {
  try {
    storage.removeItem(PREFERENCES_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

function isPreferenceRecord(value: unknown): value is Record<string, unknown> & {
  version: unknown;
  scenarioId: string;
  seed?: unknown;
  retryLimit?: unknown;
  retryBackoffMs?: unknown;
  retryJitterMs?: unknown;
  retryAmbiguousWithIdempotency?: unknown;
  circuitBreakerEnabled?: unknown;
  circuitFailureThreshold?: unknown;
  circuitRecoveryTimeoutMs?: unknown;
  circuitSuccessThreshold?: unknown;
  advancedMode?: unknown;
  providers: unknown;
} {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.scenarioId === "string" && "version" in candidate && "providers" in candidate
  );
}

function isProviderPreference(value: unknown): value is StoredProviderPreference {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const provider = value as Record<string, unknown>;
  return (
    typeof provider.id === "string" &&
    typeof provider.enabled === "boolean" &&
    typeof provider.priority === "number" &&
    Number.isInteger(provider.priority) &&
    provider.priority >= 1 &&
    provider.priority <= 999
  );
}

function isKnownProvider(id: string): boolean {
  return SIMULATED_PROVIDERS.some((provider) => provider.id === id);
}

function isRetryDuration(value: unknown): value is number {
  return (
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_BACKOFF_MS
  );
}

function isBoundedInteger(value: unknown, minimum: number, maximum: number): value is number {
  return (
    typeof value === "number" && Number.isInteger(value) && value >= minimum && value <= maximum
  );
}
