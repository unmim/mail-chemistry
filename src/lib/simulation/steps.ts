// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * Resolves one scenario step into the outcome a provider attempt produced.
 *
 * A pinned step either states the outcome or draws one from its weighted alternatives. A behavior
 * step asks the provider's profile what happens, which is where availability, reliability,
 * latency, rate limits, and quotas enter the run.
 */

import {
  createProviderRuntimeState,
  resolveBehaviorAttempt,
  type ProviderRuntimeState,
} from "@/lib/simulation/behavior";
import { selectWeighted, type RandomSource, type WeightedItem } from "@/lib/simulation/random";
import { isBehaviorScenarioStep } from "@/lib/simulation/scenario-step";
import type { ProviderConfig, ScenarioOutcome, ScenarioStep } from "@/lib/simulation/types";
import { SimulationConfigurationError } from "@/lib/simulation/validation";

/** Where the outcome of an attempt came from. */
export const OUTCOME_SOURCES = ["scenario", "seeded", "provider-behavior"] as const;

export type OutcomeSource = (typeof OUTCOME_SOURCES)[number];

export interface OutcomeSelection {
  readonly outcome: ScenarioOutcome;
  readonly source: OutcomeSource;
  /** The random draw that chose the outcome, or `null` when the scenario fixed it. */
  readonly draw: number | null;
  /** The simulated response time, or `null` when the run does not model latency. */
  readonly latencyMs: number | null;
}

/** The state a run accumulates while it moves through the providers. */
export interface SimulationRunState {
  readonly randomSource: RandomSource;
  readonly providerStates: Map<string, ProviderRuntimeState>;
  /** The simulated clock, advanced by the response time of every attempt. */
  nowMs: number;
}

export function createRunState(randomSource: RandomSource): SimulationRunState {
  return { randomSource, providerStates: new Map<string, ProviderRuntimeState>(), nowMs: 0 };
}

/**
 * Resolves one scenario step for one provider.
 *
 * The step index maps to the provider's position in the route, so a scenario describes the route
 * in priority order.
 */
export function resolveScenarioStep(
  step: ScenarioStep,
  provider: ProviderConfig,
  state: SimulationRunState,
): OutcomeSelection {
  if (isBehaviorScenarioStep(step)) {
    return resolveBehaviorStep(provider, state);
  }
  return selectScenarioOutcome(step, state.randomSource);
}

function resolveBehaviorStep(
  provider: ProviderConfig,
  state: SimulationRunState,
): OutcomeSelection {
  const profile = provider.behavior;
  if (!profile) {
    throw new SimulationConfigurationError([
      `Provider "${provider.id}" needs a behavior profile for a behavior-resolved scenario.`,
    ]);
  }

  const providerState =
    state.providerStates.get(provider.id) ?? createProviderRuntimeState(provider.id);
  state.providerStates.set(provider.id, providerState);

  const resolution = resolveBehaviorAttempt({
    profile,
    state: providerState,
    nowMs: state.nowMs,
    randomSource: state.randomSource,
  });
  state.nowMs += resolution.latencyMs;

  return {
    outcome: {
      outcome: resolution.outcome,
      failureCategory: resolution.failureCategory,
      message: resolution.message,
    },
    source: "provider-behavior",
    draw: null,
    latencyMs: resolution.latencyMs,
  };
}

/**
 * Chooses the outcome for one attempt.
 *
 * A scenario step without alternatives always produces the same outcome. A step with alternatives
 * draws from the seeded random source, so the same seed always produces the same choice and a
 * different seed may produce a different one.
 */
export function selectScenarioOutcome(
  step: ScenarioOutcome,
  randomSource: RandomSource,
): OutcomeSelection {
  const alternatives = step.alternatives ?? [];
  if (alternatives.length === 0) {
    return { outcome: step, source: "scenario", draw: null, latencyMs: null };
  }

  const candidates: WeightedItem<ScenarioOutcome>[] = [
    { value: step, weight: step.weight ?? 1 },
    ...alternatives.map((alternative) => ({ value: alternative, weight: alternative.weight })),
  ];
  const draw = randomSource.next();

  return { outcome: selectWeighted(candidates, draw), source: "seeded", draw, latencyMs: null };
}
