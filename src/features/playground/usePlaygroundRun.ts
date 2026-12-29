// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

"use client";

/**
 * The lifecycle of one simulated run.
 *
 * The hook owns the result on screen, the messages the playground shows, the run itself, the
 * keeping of a run under a name, and the replay of a kept run. The engine remains the only place
 * a simulated attempt is resolved.
 */

import { useCallback, useState, type Dispatch, type SetStateAction } from "react";
import { simulateFailover } from "@/lib/simulation/engine";
import {
  replayRequest,
  runConfigurationFrom,
  sameRunOutcome,
  type KeptRun,
} from "@/lib/simulation/run-history";
import type { ProviderConfig, SimulationResult, SimulationScenario } from "@/lib/simulation/types";
import type { ExperimentControls } from "@/features/playground/useExperimentControls";
import type { RunHistoryControls } from "@/features/playground/useRunHistory";

interface PlaygroundRunInput {
  controls: ExperimentControls;
  providers: readonly ProviderConfig[];
  setProviders: Dispatch<SetStateAction<ProviderConfig[]>>;
  /** The scenario the run will use, whether from the catalog or imported. */
  scenario: SimulationScenario | undefined;
  /** The imported scenario on screen, if any. It is never stored in the run history. */
  importedScenario: SimulationScenario | null;
  setScenarioId: Dispatch<SetStateAction<string>>;
  clearImportedScenario: () => void;
  history: RunHistoryControls;
}

export interface PlaygroundRunState {
  result: SimulationResult | null;
  errorMessage: string | null;
  noticeMessage: string | null;
  /** Runs the simulation with the configuration currently on screen. */
  runSimulation: () => void;
  /** Keeps the run on screen under a name. Reports whether the run was kept. */
  keepCurrentRun: (name: string) => boolean;
  /** Replays a kept run. */
  replayKeptRun: (run: KeptRun) => void;
  /** Drops the current result and the error message, because the configuration changed. */
  invalidate: () => void;
  /** Shows an informational message. */
  showNotice: (message: string) => void;
  /** Shows a problem with the configuration or with the run. */
  showError: (message: string) => void;
}

export function usePlaygroundRun(input: PlaygroundRunInput): PlaygroundRunState {
  const {
    controls,
    providers,
    setProviders,
    scenario,
    importedScenario,
    setScenarioId,
    clearImportedScenario,
    history,
  } = input;
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const invalidate = useCallback(() => {
    setResult(null);
    setErrorMessage(null);
  }, []);

  const showNotice = useCallback((message: string) => {
    setNoticeMessage(message);
  }, []);

  const showError = useCallback((message: string) => {
    setErrorMessage(message);
  }, []);

  const runSimulation = useCallback(() => {
    if (!scenario) {
      setErrorMessage("The selected scenario is not available.");
      return;
    }

    const requested = controls.readInputs();
    if (!requested.ok) {
      setErrorMessage(requested.message);
      return;
    }

    try {
      setResult(
        simulateFailover({
          providers,
          scenario,
          seed: requested.inputs.seed,
          retryPolicy: requested.inputs.retryPolicy,
          ...(requested.inputs.circuitBreakerPolicy
            ? { circuitBreakerPolicy: requested.inputs.circuitBreakerPolicy }
            : {}),
        }),
      );
      setErrorMessage(null);
      setNoticeMessage(null);
    } catch (error: unknown) {
      setResult(null);
      setErrorMessage(error instanceof Error ? error.message : "The simulation could not be run.");
    }
  }, [controls, providers, scenario]);

  const keepCurrentRun = useCallback(
    (name: string): boolean => {
      if (!result) {
        setErrorMessage("Run a simulation before keeping a run.");
        return false;
      }
      if (importedScenario) {
        setErrorMessage(
          "A run of an imported scenario cannot be kept, because the imported scenario is not stored in this browser.",
        );
        return false;
      }

      const kept = history.keep(name, runConfigurationFrom(result, providers), result);
      if (!kept.ok) {
        setErrorMessage(kept.message);
        return false;
      }

      setErrorMessage(null);
      setNoticeMessage(`Kept the run "${name.trim()}".`);
      return true;
    },
    [history, importedScenario, providers, result],
  );

  const replayKeptRun = useCallback(
    (run: KeptRun) => {
      const request = replayRequest(run.configuration);
      if (!request.ok) {
        setErrorMessage(request.message);
        return;
      }

      try {
        const replayed = simulateFailover(request.request);
        setProviders(run.configuration.providers.map((provider) => ({ ...provider })));
        clearImportedScenario();
        setScenarioId(run.configuration.scenarioId);
        controls.restore({
          seed: run.configuration.seed,
          retryLimit: run.configuration.retryPolicy.maxRetries,
          backoffMs: run.configuration.retryPolicy.backoffMs,
          jitterMs: run.configuration.retryPolicy.jitterMs,
          retryAmbiguous: run.configuration.retryPolicy.retryAmbiguousWithIdempotency,
          circuitEnabled: run.configuration.circuitPolicy.enabled,
          failureThreshold: run.configuration.circuitPolicy.failureThreshold,
          recoveryTimeoutMs: run.configuration.circuitPolicy.recoveryTimeoutMs,
          successThreshold: run.configuration.circuitPolicy.successThreshold,
        });
        setResult(replayed);
        setErrorMessage(null);
        setNoticeMessage(
          sameRunOutcome(run.result, replayed)
            ? `Replayed "${run.name}". The engine reproduced the same simulated outcome.`
            : `Replayed "${run.name}". The engine produced a different outcome than the kept run.`,
        );
      } catch (error: unknown) {
        setResult(null);
        setErrorMessage(error instanceof Error ? error.message : "The run could not be replayed.");
      }
    },
    [clearImportedScenario, controls, setProviders, setScenarioId],
  );

  return {
    result,
    errorMessage,
    noticeMessage,
    runSimulation,
    keepCurrentRun,
    replayKeptRun,
    invalidate,
    showNotice,
    showError,
  };
}
