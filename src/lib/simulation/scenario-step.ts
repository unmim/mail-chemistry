// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * Type guards for scenario steps.
 *
 * A scenario step is either a pinned outcome or a request to resolve the outcome from the
 * provider's behavior profile. The guard lives in its own module so that validation and the
 * engine can both use it without importing each other.
 */

import type {
  BehaviorScenarioStep,
  ScenarioStep,
  SimulationScenario,
} from "@/lib/simulation/types";

export function isBehaviorScenarioStep(step: ScenarioStep): step is BehaviorScenarioStep {
  return "resolve" in step && step.resolve === "provider-behavior";
}

/**
 * Whether a scenario resolves at least one outcome from a provider's behavior profile.
 *
 * The playground uses the answer to tell the user when an edited profile can change the run and
 * when the scenario pins every outcome instead.
 */
export function scenarioUsesProviderBehavior(scenario: SimulationScenario): boolean {
  return scenario.outcomes.some((step) => isBehaviorScenarioStep(step));
}
