// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * Validates a simulation request before the engine runs it.
 *
 * Invalid configurations are rejected explicitly with a list of issues, so the playground can
 * explain what is wrong instead of silently substituting a result.
 */

import type {
  FailureCategory,
  ProviderConfig,
  ScenarioOutcome,
  SimulationRequest,
  SimulationScenario,
} from "@/lib/simulation/types";
import { isValidSimulationSeed, MAX_SIMULATION_SEED } from "@/lib/simulation/random";
import {
  validateCircuitBreakerPolicyValues,
  validateRetryPolicyValues,
} from "@/lib/simulation/policy-validation";
import { getEligibleProviders } from "@/lib/simulation/route";
import { isBehaviorScenarioStep } from "@/lib/simulation/scenario-step";
import { validateBehaviorProfile } from "@/lib/simulation/behavior-profile";

const MAX_PROVIDERS = 20;
const MAX_PROVIDER_NAME_LENGTH = 100;
const PROVIDER_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

const OUTCOME_CATEGORIES: Record<string, readonly FailureCategory[]> = {
  rejected: ["network", "rate-limit", "provider-error", "quota-exhausted"],
  unavailable: ["unavailable"],
  accepted: ["none", "accepted-unconfirmed"],
  delivered: ["none"],
  "delivery-failed": ["delivery-failure"],
  timeout: ["timeout"],
  ambiguous: ["unknown"],
};

export class SimulationConfigurationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid simulation configuration: ${issues.join("; ")}`);
    this.name = "SimulationConfigurationError";
    this.issues = issues;
  }
}

export function validateSimulationRequest(request: SimulationRequest): string[] {
  const issues: string[] = [];
  validateProviders(request.providers, issues);
  validateScenario(request.scenario, issues);
  validateRandomSource(request, issues);
  issues.push(...validateRetryPolicyValues(request.retryPolicy));
  issues.push(...validateCircuitBreakerPolicyValues(request.circuitBreakerPolicy));
  validateBehaviorSteps(request, issues);

  const enabledCount = request.providers.filter((provider) => provider.enabled).length;
  if (enabledCount > request.scenario.outcomes.length) {
    issues.push("The selected scenario does not define enough outcomes for all enabled providers.");
  }

  return issues;
}

function validateRandomSource(request: SimulationRequest, issues: string[]): void {
  const hasSeed = request.seed !== undefined;
  const hasRandomSource = request.randomSource !== undefined;

  if (hasSeed && hasRandomSource) {
    issues.push("Provide either a simulation seed or a random source, not both.");
    return;
  }

  if (hasSeed && !isValidSimulationSeed(request.seed ?? 0)) {
    issues.push(`Simulation seed must be an integer from 0 to ${MAX_SIMULATION_SEED}.`);
  }

  if (hasRandomSource) {
    const randomSource = request.randomSource;
    if (
      !randomSource ||
      !isValidSimulationSeed(randomSource.seed) ||
      typeof randomSource.next !== "function"
    ) {
      issues.push("The random source must expose a valid seed and a next function.");
    }
  }
}

function validateProviders(providers: readonly ProviderConfig[], issues: string[]): void {
  if (providers.length === 0 || providers.length > MAX_PROVIDERS) {
    issues.push(`Provider count must be between 1 and ${MAX_PROVIDERS}.`);
  }

  const ids = new Set<string>();
  const priorities = new Set<number>();

  for (const provider of providers) {
    if (!PROVIDER_ID_PATTERN.test(provider.id)) {
      issues.push(`Provider id "${provider.id}" is invalid.`);
    }
    if (ids.has(provider.id)) {
      issues.push(`Provider id "${provider.id}" is duplicated.`);
    }
    ids.add(provider.id);

    if (provider.name.trim().length === 0 || provider.name.length > MAX_PROVIDER_NAME_LENGTH) {
      issues.push(
        `Provider "${provider.id}" must have a name of 1-${MAX_PROVIDER_NAME_LENGTH} characters.`,
      );
    }
    if (!Number.isInteger(provider.priority) || provider.priority < 1 || provider.priority > 999) {
      issues.push(`Provider "${provider.id}" must have an integer priority from 1 to 999.`);
    }
    if (priorities.has(provider.priority)) {
      issues.push(`Priority ${provider.priority} is duplicated.`);
    }
    priorities.add(provider.priority);

    if (!provider.capabilities.includes("send")) {
      issues.push(`Provider "${provider.id}" must support the simulated send capability.`);
    }

    if (provider.behavior !== undefined) {
      issues.push(
        ...validateBehaviorProfile(provider.behavior, `Provider "${provider.id}" behavior profile`),
      );
    }
  }
}

/**
 * Checks that every provider a behavior step points at can actually resolve a behavior.
 *
 * The step index maps to the provider's position in the route, so the two lists are compared in
 * the same order the engine uses.
 */
function validateBehaviorSteps(request: SimulationRequest, issues: string[]): void {
  const eligibleProviders = getEligibleProviders(request.providers);

  for (const [index, provider] of eligibleProviders.entries()) {
    const step = request.scenario.outcomes[index];
    if (!step || !isBehaviorScenarioStep(step)) {
      continue;
    }
    if (!provider.behavior) {
      issues.push(
        `Provider "${provider.id}" needs a behavior profile for a behavior-resolved scenario.`,
      );
    }
  }
}

/**
 * Validates a scenario on its own.
 *
 * The engine validates a whole request, but a scenario document carries only the scenario, so the
 * scenario checks are also available on their own.
 */
export function validateScenarioDefinition(scenario: SimulationScenario): string[] {
  const issues: string[] = [];
  validateScenario(scenario, issues);
  return issues;
}

function validateScenario(scenario: SimulationScenario, issues: string[]): void {
  if (!scenario.id.trim()) {
    issues.push("Scenario id must not be empty.");
  }
  if (!scenario.version.trim()) {
    issues.push("Scenario version must not be empty.");
  }
  if (scenario.outcomes.length === 0) {
    issues.push("Scenario must define at least one outcome.");
  }

  for (const [index, step] of scenario.outcomes.entries()) {
    if (isBehaviorScenarioStep(step)) {
      continue;
    }
    validateScenarioOutcome(step, `Scenario outcome ${index + 1}`, issues);
  }
}

function validateScenarioOutcome(outcome: ScenarioOutcome, label: string, issues: string[]): void {
  validateOutcomeShape(outcome, label, issues);

  if (outcome.weight !== undefined && (!Number.isFinite(outcome.weight) || outcome.weight <= 0)) {
    issues.push(`${label} must have a positive weight.`);
  }

  for (const [index, alternative] of (outcome.alternatives ?? []).entries()) {
    const alternativeLabel = `${label} alternative ${index + 1}`;
    validateOutcomeShape(alternative, alternativeLabel, issues);
    if (!Number.isFinite(alternative.weight) || alternative.weight <= 0) {
      issues.push(`${alternativeLabel} must have a positive weight.`);
    }
  }
}

function validateOutcomeShape(
  outcome: Pick<ScenarioOutcome, "outcome" | "failureCategory" | "message">,
  label: string,
  issues: string[],
): void {
  const allowedCategories = OUTCOME_CATEGORIES[outcome.outcome];
  if (!allowedCategories || !allowedCategories.includes(outcome.failureCategory)) {
    issues.push(`${label} has an incompatible failure category.`);
  }
  if (!outcome.message.trim()) {
    issues.push(`${label} must include an explanation.`);
  }
}
