// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

"use client";

import { useCallback, useState } from "react";
import { applyBeginnerPreset, getBeginnerPreset } from "@/lib/simulation/presets";
import { getSimulationScenario } from "@/lib/simulation/scenarios";
import { scenarioUsesProviderBehavior } from "@/lib/simulation/scenario-step";
import type { Challenge, ChallengeControl } from "@/lib/simulation/challenge";
import { MAIL_CHEMISTRY_MISSIONS, getMission } from "@/lib/simulation/missions";
import {
  missionLevelFor,
  missionProgressStates,
  totalMissionXp,
} from "@/lib/simulation/progression";
import type { SimulationScenario } from "@/lib/simulation/types";
import { AdvancedControls } from "@/features/playground/AdvancedControls";
import { challengePolicyValues } from "@/features/playground/challenge-policies";
import { ScenarioControl } from "@/features/playground/ExperimentControls";
import { BeginnerPresets } from "@/features/playground/BeginnerPresets";
import { EducatorPanel } from "@/features/playground/EducatorPanel";
import { GlossaryTerm } from "@/features/playground/GlossaryTerm";
import { IncidentRoom } from "@/features/playground/IncidentRoom";
import { MissionPanel } from "@/features/playground/MissionPanel";
import { ProviderPanel } from "@/features/playground/ProviderPanel";
import { ProviderMap } from "@/features/playground/ProviderMap";
import { ProviderProfileEditor } from "@/features/playground/ProviderProfileEditor";
import { MessageTimeline } from "@/features/playground/MessageTimeline";
import { RunHistory } from "@/features/playground/RunHistory";
import { ScenarioFiles } from "@/features/playground/ScenarioFiles";
import { SimulationResultPanel } from "@/features/playground/SimulationResultPanel";
import { UnderstandPanel } from "@/features/playground/UnderstandPanel";
import { useExperimentControls } from "@/features/playground/useExperimentControls";
import { useChallengeProgress } from "@/features/playground/useChallengeProgress";
import { useIncidentChallenge } from "@/features/playground/useIncidentChallenge";
import { usePlaygroundRun } from "@/features/playground/usePlaygroundRun";
import { useProviderProfiles } from "@/features/playground/useProviderProfiles";
import { useProviderRoute } from "@/features/playground/useProviderRoute";
import { useRunHistory } from "@/features/playground/useRunHistory";
import { useStoredPreferences } from "@/features/playground/useStoredPreferences";

export function Playground() {
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [activeMissionId, setActiveMissionId] = useState<string | null>(null);
  const [importedScenario, setImportedScenario] = useState<SimulationScenario | null>(null);
  const controls = useExperimentControls();
  const {
    providers,
    scenarioId,
    advancedMode,
    setProviders,
    setScenarioId,
    setAdvancedMode,
    resetExperiment,
    clearStored,
    storageNotice,
  } = useStoredPreferences(controls);

  const scenario = importedScenario ?? getSimulationScenario(scenarioId);
  const behaviorScenario = scenario ? scenarioUsesProviderBehavior(scenario) : false;
  const clearImportedScenario = useCallback(() => {
    setImportedScenario(null);
  }, []);

  const history = useRunHistory();
  const {
    result,
    errorMessage,
    noticeMessage,
    runSimulation,
    keepCurrentRun,
    replayKeptRun,
    invalidate,
    showNotice,
    showError,
  } = usePlaygroundRun({
    controls,
    providers,
    setProviders,
    scenario,
    importedScenario,
    setScenarioId,
    clearImportedScenario,
    history,
  });

  const handleRouteChanged = useCallback(() => {
    setActivePresetId(null);
    invalidate();
  }, [invalidate]);

  /** Reveals the advanced controls, for a challenge that allows one of them. */
  const revealAdvancedControls = useCallback(() => {
    setAdvancedMode(true);
  }, [setAdvancedMode]);

  const route = useProviderRoute(setProviders, handleRouteChanged);
  const profiles = useProviderProfiles(providers, route.applyProfile);

  const incident = useIncidentChallenge(result, {
    setProviders,
    setScenarioId,
    restoreSeed: controls.restoreSeed,
    applyPolicies: applyChallengePolicies,
    revealAdvancedControls,
    invalidate,
  });

  const progress = useChallengeProgress(incident.activeChallenge, incident.evaluation);

  /**
   * The mission that is running.
   *
   * Missions and Incident Room challenges share one active-challenge state, so only one challenge
   * ever runs and only the panel that started it shows the active view. The mission view stays
   * only while the shared challenge is still the mission's own challenge.
   */
  const selectedMission = activeMissionId === null ? null : (getMission(activeMissionId) ?? null);
  const missionIsActive =
    selectedMission !== null && incident.activeChallenge?.id === selectedMission.challengeId;
  const missionStates = missionProgressStates(progress.progress, MAIL_CHEMISTRY_MISSIONS);
  const missionXp = totalMissionXp(progress.progress, MAIL_CHEMISTRY_MISSIONS);
  const missionLevel = missionLevelFor(missionXp);

  const allowedControls = incident.allowedControls;
  const allowsControl = (control: ChallengeControl): boolean =>
    allowedControls === null || allowedControls.includes(control);

  function updateScenario(nextScenarioId: string): void {
    setImportedScenario(null);
    setScenarioId(nextScenarioId);
    setActivePresetId(null);
    invalidate();
  }

  /**
   * Uses a scenario loaded from a local file.
   *
   * The imported scenario lives only in this component's state: it is not written to preferences
   * or to the kept run history, and it is dropped by a reset, a clear, a preset, a challenge, or
   * choosing another scenario.
   */
  function importScenarioFile(nextScenario: SimulationScenario): void {
    if (incident.activeChallenge) {
      showError("Leave the challenge before importing a scenario.");
      return;
    }
    setImportedScenario(nextScenario);
    setActivePresetId(null);
    invalidate();
    showNotice(
      `Imported the scenario "${nextScenario.name}". It stays in this browser as simulated data; run the simulation to see it.`,
    );
  }

  function updateControl(change: () => void): void {
    change();
    setActivePresetId(null);
    invalidate();
  }

  /**
   * Loads a beginner starting point.
   *
   * The preset replaces the route, the scenario, and the policies, so the run it produces is
   * exactly the run the starting point describes.
   */
  function applyPreset(presetId: string): void {
    const preset = getBeginnerPreset(presetId);
    if (!preset) {
      showError("That starting point is not available.");
      return;
    }

    setProviders((current) => applyBeginnerPreset(preset, current));
    setImportedScenario(null);
    setScenarioId(preset.scenarioId);
    setActivePresetId(preset.id);
    controls.restore({ seed: preset.seed });
    controls.resetPolicies();
    invalidate();
    showNotice(`Loaded the starting point "${preset.name}". Run the simulation to see it.`);
  }

  function toggleAdvancedMode(): void {
    setAdvancedMode((current) => !current);
  }

  /**
   * Starts a challenge.
   *
   * The challenge replaces the route, the scenario, the seed, and the policies, so the run it
   * produces is exactly the run the challenge describes. Starting one from the Incident Room ends
   * the mission view, because the two panels share the same active challenge.
   */
  function startChallenge(challengeId: string): void {
    setImportedScenario(null);
    incident.startChallenge(challengeId);
    setActiveMissionId(null);
    setActivePresetId(null);
    showNotice("Loaded the challenge. Run the simulation to see how the route handles it.");
  }

  /**
   * Starts a mission.
   *
   * The mission starts the challenge it runs, which replaces the route, the scenario, the seed,
   * and the policies, so the run it produces is exactly the run the mission describes.
   */
  function startMission(missionId: string): void {
    const mission = getMission(missionId);
    if (!mission) {
      return;
    }
    setImportedScenario(null);
    incident.startChallenge(mission.challengeId);
    setActiveMissionId(mission.id);
    setActivePresetId(null);
    showNotice("Loaded the mission. Run the simulation to see how the route handles it.");
  }

  /** Leaves the running mission without changing the playground's configuration. */
  function leaveMission(): void {
    incident.leaveChallenge();
    setActiveMissionId(null);
  }

  /**
   * Applies the policies a challenge pins.
   *
   * A challenge that pins no policy gets the default policies, so a challenge never inherits the
   * retry or circuit-breaker settings of an earlier experiment.
   */
  function applyChallengePolicies(challenge: Challenge): void {
    controls.resetPolicies();
    controls.restore(challengePolicyValues(challenge));
  }

  function resetPlayground(): void {
    resetExperiment();
    setImportedScenario(null);
    setActivePresetId(null);
    invalidate();
    showNotice("The playground was reset to its default simulated route.");
  }

  /**
   * Clears every local trace of the playground.
   *
   * The preferences, the kept runs, and the challenge progress are three separate browser records,
   * so all three are cleared.
   */
  function clearLocalData(): void {
    const cleared = clearStored();
    history.clear();
    progress.clear();
    setImportedScenario(null);
    setActivePresetId(null);
    invalidate();
    showNotice(
      cleared
        ? "Mail-Chemistry's local preferences, kept runs, and challenge progress were cleared."
        : "Local preferences could not be cleared in this browser.",
    );
  }

  return (
    <div className="playground">
      <section className="panel control-panel" aria-labelledby="scenario-panel-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Experiment</p>
            <h2 id="scenario-panel-heading">Set up the experiment</h2>
          </div>
          <span className="simulation-chip">No email is sent</span>
        </div>

        <label className="toggle-label mode-toggle">
          <input
            type="checkbox"
            aria-label="Show the advanced controls"
            checked={advancedMode}
            onChange={toggleAdvancedMode}
          />
          <span>
            Show the advanced controls (seed, retry policy, circuit breaker, provider profiles)
          </span>
        </label>
        <p className="field-help">
          The advanced controls let you set the <GlossaryTerm entryId="seed">seed</GlossaryTerm>,
          the <GlossaryTerm entryId="retry">retry policy</GlossaryTerm>, the{" "}
          <GlossaryTerm entryId="circuit-breaker">circuit breaker</GlossaryTerm>, and each
          provider&apos;s own behavior profile. The beginner starting points below set those up for
          you.
        </p>

        <div className="control-workbench">
          <div className="control-setup">
            <MissionPanel
              activeMission={missionIsActive && selectedMission ? selectedMission : null}
              activeChallenge={missionIsActive ? incident.activeChallenge : null}
              evaluation={incident.evaluation}
              completionStateFor={progress.stateFor}
              missionStates={missionStates}
              xpTotal={missionXp}
              level={missionLevel}
              onStartMission={startMission}
              onLeaveMission={leaveMission}
            />

            <BeginnerPresets activePresetId={activePresetId} onApplyPreset={applyPreset} />

            <IncidentRoom
              activeChallenge={missionIsActive ? null : incident.activeChallenge}
              evaluation={incident.evaluation}
              completionStateFor={progress.stateFor}
              completedCount={progress.completedCount}
              onStartChallenge={startChallenge}
              onLeaveChallenge={incident.leaveChallenge}
            />
          </div>

          <div className="control-launch">
            <ScenarioControl
              scenarioId={scenarioId}
              importedScenario={importedScenario}
              onScenarioChange={updateScenario}
              disabled={incident.activeChallenge !== null}
            />
            <ScenarioFiles
              scenario={scenario ?? null}
              importDisabled={incident.activeChallenge !== null}
              onImport={importScenarioFile}
              onError={showError}
              onNotice={showNotice}
            />
            {advancedMode ? (
              <AdvancedControls
                controls={controls}
                allowedControls={allowedControls}
                onChange={updateControl}
              />
            ) : null}

            <div className="button-row">
              <button type="button" className="primary-button" onClick={runSimulation}>
                Run simulation
              </button>
              <button type="button" className="secondary-button" onClick={resetPlayground}>
                Reset playground
              </button>
              <button type="button" className="text-button" onClick={clearLocalData}>
                Clear local data
              </button>
            </div>

            {errorMessage ? (
              <p className="message message-error" role="alert">
                {errorMessage}
              </p>
            ) : null}
            {(noticeMessage ?? history.storageNotice ?? progress.storageNotice ?? storageNotice) ? (
              <p className="message" role="status">
                {noticeMessage ?? history.storageNotice ?? progress.storageNotice ?? storageNotice}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <div className="playground-grid">
        <div className="playground-column">
          <ProviderMap providers={providers} result={result} />
          <ProviderPanel
            providers={providers}
            onToggle={route.toggleProvider}
            onMove={route.moveProvider}
            canToggle={allowsControl("provider-enablement")}
            canReorder={allowsControl("provider-order")}
          />
          {advancedMode && allowsControl("provider-profile") ? (
            <ProviderProfileEditor
              providers={providers}
              drafts={profiles.drafts}
              issues={profiles.issues}
              behaviorScenario={behaviorScenario}
              onChange={profiles.change}
              onReset={profiles.reset}
            />
          ) : null}
        </div>
        <div className="playground-column">
          <SimulationResultPanel result={result} />
          <MessageTimeline result={result} />
          <RunHistory
            runs={history.runs}
            selectedIds={history.selectedIds}
            hasResult={result !== null}
            onKeep={keepCurrentRun}
            onReplay={replayKeptRun}
            onRemove={history.remove}
            onClear={history.clear}
            onToggleSelection={history.toggleSelection}
          />
        </div>
      </div>

      <UnderstandPanel />
      <EducatorPanel />
    </div>
  );
}
