// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The experiment controls of the playground.
 *
 * The components are presentational: they report what the user typed, and the playground owns the
 * state and decides what a valid value is.
 */

import { MAX_SIMULATION_SEED } from "@/lib/simulation/random";
import {
  MAX_FAILURE_THRESHOLD,
  MAX_RECOVERY_TIMEOUT_MS,
  MAX_SUCCESS_THRESHOLD,
} from "@/lib/simulation/circuit-breaker";
import { MAX_BACKOFF_MS, MAX_RETRIES } from "@/lib/simulation/retry";
import { getSimulationScenario, SIMULATION_SCENARIOS } from "@/lib/simulation/scenarios";
import type { SimulationScenario } from "@/lib/simulation/types";
import { GlossaryTerm } from "@/features/playground/GlossaryTerm";
import { UnderstandLink } from "@/features/playground/UnderstandLink";

/** The select value of an imported scenario, which is never persisted as a preference. */
export const IMPORTED_SCENARIO_VALUE = "__imported-scenario__";

export interface ScenarioControlProps {
  scenarioId: string;
  /** The imported scenario currently loaded, if any. It takes precedence over the catalog. */
  importedScenario?: SimulationScenario | null;
  onScenarioChange: (scenarioId: string) => void;
  /** Whether the scenario is fixed, for example because a challenge pins it. */
  disabled?: boolean;
}

export function ScenarioControl({
  scenarioId,
  importedScenario = null,
  onScenarioChange,
  disabled = false,
}: ScenarioControlProps) {
  const activeDescription =
    importedScenario?.description ??
    getSimulationScenario(scenarioId)?.description ??
    "Choose a scenario to control the simulated provider outcomes.";

  return (
    <div className="scenario-controls">
      <label className="field-label" htmlFor="scenario-select">
        Simulated scenario
      </label>
      <select
        id="scenario-select"
        value={importedScenario ? IMPORTED_SCENARIO_VALUE : scenarioId}
        disabled={disabled}
        onChange={(event) => onScenarioChange(event.target.value)}
      >
        {importedScenario ? (
          <option value={IMPORTED_SCENARIO_VALUE}>{importedScenario.name} (imported)</option>
        ) : null}
        {SIMULATION_SCENARIOS.map((scenario) => (
          <option key={scenario.id} value={scenario.id}>
            {scenario.name}
          </option>
        ))}
      </select>
      <p className="field-help">
        {disabled
          ? "The running challenge fixes the scenario, so the run stays comparable."
          : activeDescription}
      </p>
    </div>
  );
}

export interface SeedControlProps {
  seedText: string;
  onSeedTextChange: (seedText: string) => void;
}

export function SeedControl({ seedText, onSeedTextChange }: SeedControlProps) {
  return (
    <div className="scenario-controls">
      <label className="field-label" htmlFor="simulation-seed">
        Simulation seed
      </label>
      <input
        id="simulation-seed"
        className="seed-input"
        type="number"
        inputMode="numeric"
        min={0}
        max={MAX_SIMULATION_SEED}
        step={1}
        value={seedText}
        onChange={(event) => onSeedTextChange(event.target.value)}
      />
      <p className="field-help">
        The same <GlossaryTerm entryId="seed">seed</GlossaryTerm> always reproduces the same
        simulated run, so a result can be shared and replayed exactly.
      </p>
    </div>
  );
}

export interface RetryPolicyControlProps {
  retryLimitText: string;
  backoffText: string;
  jitterText: string;
  retryAmbiguous: boolean;
  onRetryLimitTextChange: (value: string) => void;
  onBackoffTextChange: (value: string) => void;
  onJitterTextChange: (value: string) => void;
  onRetryAmbiguousChange: (value: boolean) => void;
}

export function RetryPolicyControl({
  retryLimitText,
  backoffText,
  jitterText,
  retryAmbiguous,
  onRetryLimitTextChange,
  onBackoffTextChange,
  onJitterTextChange,
  onRetryAmbiguousChange,
}: RetryPolicyControlProps) {
  return (
    <fieldset className="policy-fieldset">
      <legend>Retry policy</legend>
      <div className="policy-grid">
        <NumberControl
          id="retry-limit"
          label="Retry limit"
          value={retryLimitText}
          maximum={MAX_RETRIES}
          onChange={onRetryLimitTextChange}
        />
        <NumberControl
          id="retry-backoff"
          label="Retry backoff (ms)"
          value={backoffText}
          maximum={MAX_BACKOFF_MS}
          onChange={onBackoffTextChange}
        />
        <NumberControl
          id="retry-jitter"
          label="Retry jitter (ms)"
          value={jitterText}
          maximum={MAX_BACKOFF_MS}
          onChange={onJitterTextChange}
        />
      </div>
      <label className="toggle-label policy-toggle">
        <input
          type="checkbox"
          aria-label="Allow an idempotency-protected retry after an ambiguous result"
          checked={retryAmbiguous}
          onChange={(event) => onRetryAmbiguousChange(event.target.checked)}
        />
        <span>Allow an idempotency-protected retry after an ambiguous result</span>
      </label>
      <p className="field-help">
        A <GlossaryTerm entryId="retry">retry</GlossaryTerm> only repeats the same provider after a
        definitive, non-delivering outcome. The last option also allows asking a provider that
        supports <GlossaryTerm entryId="idempotency">idempotency keys</GlossaryTerm> again after an
        ambiguous result, because the repeated request cannot create a second message.
      </p>
      <p className="field-help">
        <UnderstandLink conceptId="retries-and-backoff">
          How retries, backoff, and jitter work in practice
        </UnderstandLink>
      </p>
      <p className="field-help">
        <UnderstandLink conceptId="idempotency-and-duplicates">
          Why an idempotency key makes a repeated send safe
        </UnderstandLink>
      </p>
    </fieldset>
  );
}

interface NumberControlProps {
  id: string;
  label: string;
  value: string;
  minimum?: number;
  maximum: number;
  onChange: (value: string) => void;
}

function NumberControl({ id, label, value, minimum = 0, maximum, onChange }: NumberControlProps) {
  return (
    <div className="scenario-controls">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="seed-input"
        type="number"
        inputMode="numeric"
        min={minimum}
        max={maximum}
        step={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export interface CircuitBreakerControlProps {
  enabled: boolean;
  failureThresholdText: string;
  recoveryTimeoutText: string;
  successThresholdText: string;
  onEnabledChange: (value: boolean) => void;
  onFailureThresholdTextChange: (value: string) => void;
  onRecoveryTimeoutTextChange: (value: string) => void;
  onSuccessThresholdTextChange: (value: string) => void;
}

export function CircuitBreakerControl({
  enabled,
  failureThresholdText,
  recoveryTimeoutText,
  successThresholdText,
  onEnabledChange,
  onFailureThresholdTextChange,
  onRecoveryTimeoutTextChange,
  onSuccessThresholdTextChange,
}: CircuitBreakerControlProps) {
  return (
    <fieldset className="policy-fieldset">
      <legend>Circuit breaker</legend>
      <label className="toggle-label policy-toggle">
        <input
          type="checkbox"
          aria-label="Enable the simulated circuit breaker"
          checked={enabled}
          onChange={(event) => onEnabledChange(event.target.checked)}
        />
        <span>Enable the simulated circuit breaker</span>
      </label>
      <div className="policy-grid">
        <NumberControl
          id="circuit-failure-threshold"
          label="Failure threshold"
          value={failureThresholdText}
          minimum={1}
          maximum={MAX_FAILURE_THRESHOLD}
          onChange={onFailureThresholdTextChange}
        />
        <NumberControl
          id="circuit-recovery-timeout"
          label="Recovery timeout (ms)"
          value={recoveryTimeoutText}
          maximum={MAX_RECOVERY_TIMEOUT_MS}
          onChange={onRecoveryTimeoutTextChange}
        />
        <NumberControl
          id="circuit-success-threshold"
          label="Success threshold"
          value={successThresholdText}
          minimum={1}
          maximum={MAX_SUCCESS_THRESHOLD}
          onChange={onSuccessThresholdTextChange}
        />
      </div>
      <p className="field-help">
        A <GlossaryTerm entryId="circuit-breaker">circuit breaker</GlossaryTerm> stops the route
        from retrying a provider that keeps failing. After the failure threshold, the route moves
        on. Once the recovery timeout has passed, the engine may send one recovery probe; a
        successful probe closes the circuit again.
      </p>
      <p className="field-help">
        <UnderstandLink conceptId="circuit-breakers">
          How a circuit breaker and its recovery probe work in practice
        </UnderstandLink>
      </p>
    </fieldset>
  );
}
