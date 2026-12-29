// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

"use client";

/**
 * The persisted half of the playground.
 *
 * The hook owns the provider route, the selected scenario, the interface mode, and the one local
 * preference record. It reads the stored record as untrusted input, validates it through the
 * storage abstraction, and writes back only the validated, non-sensitive values.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { createDefaultProviderConfigs, getDefaultProviderBehavior } from "@/lib/providers/catalog";
import { DEFAULT_SCENARIO_ID } from "@/lib/simulation/scenarios";
import { sameBehaviorProfile } from "@/lib/simulation/behavior-profile";
import type { ProviderConfig } from "@/lib/simulation/types";
import { clearPreferences, readPreferences, writePreferences } from "@/lib/storage/preferences";
import type { ExperimentControls } from "@/features/playground/useExperimentControls";

export interface StoredPlaygroundState {
  providers: ProviderConfig[];
  scenarioId: string;
  advancedMode: boolean;
  setProviders: Dispatch<SetStateAction<ProviderConfig[]>>;
  setScenarioId: Dispatch<SetStateAction<string>>;
  setAdvancedMode: Dispatch<SetStateAction<boolean>>;
  /** Restores the default route, the default scenario, and the default controls. */
  resetExperiment: () => void;
  /** Clears the stored record and restores the defaults. Reports whether the record was removed. */
  clearStored: () => boolean;
  /** A problem with the browser's storage, if there was one. */
  storageNotice: string | null;
}

export function useStoredPreferences(controls: ExperimentControls): StoredPlaygroundState {
  const [providers, setProviders] = useState<ProviderConfig[]>(createDefaultProviderConfigs);
  const [scenarioId, setScenarioId] = useState<string>(DEFAULT_SCENARIO_ID);
  const [advancedMode, setAdvancedMode] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const suppressNextPersistence = useRef(false);
  const { restore, reset } = controls;

  useEffect(() => {
    try {
      const preferences = readPreferences(window.localStorage);
      if (preferences) {
        const storedById = new Map(
          preferences.providers.map((provider) => [provider.id, provider]),
        );
        setProviders((current) =>
          current.map((provider) => {
            const stored = storedById.get(provider.id);
            if (!stored) {
              return provider;
            }
            return {
              ...provider,
              enabled: stored.enabled,
              priority: stored.priority,
              ...(stored.behavior === undefined ? {} : { behavior: stored.behavior }),
            };
          }),
        );
        setScenarioId(preferences.scenarioId);
        setAdvancedMode(preferences.advancedMode ?? false);
        restore({
          seed: preferences.seed,
          retryLimit: preferences.retryLimit,
          backoffMs: preferences.retryBackoffMs,
          jitterMs: preferences.retryJitterMs,
          retryAmbiguous: preferences.retryAmbiguousWithIdempotency,
          circuitEnabled: preferences.circuitBreakerEnabled,
          failureThreshold: preferences.circuitFailureThreshold,
          recoveryTimeoutMs: preferences.circuitRecoveryTimeoutMs,
          successThreshold: preferences.circuitSuccessThreshold,
        });
      }
    } catch {
      setStorageNotice("Local preferences are unavailable in this browser.");
    } finally {
      setPreferencesLoaded(true);
    }
  }, [restore]);

  useEffect(() => {
    if (!preferencesLoaded) {
      return;
    }
    if (suppressNextPersistence.current) {
      suppressNextPersistence.current = false;
      return;
    }

    const saved = writePreferences(window.localStorage, {
      version: 1,
      scenarioId,
      seed: controls.numbers.seed,
      retryLimit: controls.numbers.retryLimit,
      retryBackoffMs: controls.numbers.backoffMs,
      retryJitterMs: controls.numbers.jitterMs,
      retryAmbiguousWithIdempotency: controls.values.retryAmbiguous,
      circuitBreakerEnabled: controls.values.circuitEnabled,
      circuitFailureThreshold: controls.numbers.failureThreshold,
      circuitRecoveryTimeoutMs: controls.numbers.recoveryTimeoutMs,
      circuitSuccessThreshold: controls.numbers.successThreshold,
      advancedMode,
      providers: providers.map((provider) => {
        const defaultBehavior = getDefaultProviderBehavior(provider.id);
        const isEdited = !sameBehaviorProfile(provider.behavior, defaultBehavior);
        return {
          id: provider.id,
          enabled: provider.enabled,
          priority: provider.priority,
          ...(isEdited && provider.behavior ? { behavior: provider.behavior } : {}),
        };
      }),
    });
    if (!saved) {
      setStorageNotice("Local preferences could not be saved in this browser.");
    }
  }, [
    advancedMode,
    controls.numbers.backoffMs,
    controls.numbers.failureThreshold,
    controls.numbers.jitterMs,
    controls.numbers.recoveryTimeoutMs,
    controls.numbers.retryLimit,
    controls.numbers.seed,
    controls.numbers.successThreshold,
    controls.values.circuitEnabled,
    controls.values.retryAmbiguous,
    preferencesLoaded,
    providers,
    scenarioId,
  ]);

  const resetExperiment = useCallback(() => {
    setProviders(createDefaultProviderConfigs());
    setScenarioId(DEFAULT_SCENARIO_ID);
    reset();
  }, [reset]);

  const clearStored = useCallback(() => {
    const cleared = clearPreferences(window.localStorage);
    suppressNextPersistence.current = true;
    setProviders(createDefaultProviderConfigs());
    setScenarioId(DEFAULT_SCENARIO_ID);
    setAdvancedMode(false);
    reset();
    return cleared;
  }, [reset]);

  return {
    providers,
    scenarioId,
    advancedMode,
    setProviders,
    setScenarioId,
    setAdvancedMode,
    resetExperiment,
    clearStored,
    storageNotice,
  };
}
