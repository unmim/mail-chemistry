// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The schema of an Incident Room challenge.
 *
 * A challenge is data: a scenario, a route, a seed, and the learning material around them. It may
 * never change an executable rule of the engine. The engine's safety invariant still decides what
 * happens, so a challenge can only describe and score what already happened.
 *
 * This module owns the shape of a challenge and nothing else. The authoring rules that keep one
 * honest live in `challenge-rules.ts`, and the comparison of a recorded run with the challenge's
 * outcomes lives in `challenge-outcome.ts`, so the schema stays a description of the data.
 */

import type {
  DeliveryState,
  ProviderBehaviorProfile,
  ResolvedCircuitBreakerPolicy,
  ResolvedRetryPolicy,
  SimulationStatus,
} from "@/lib/simulation/types";

/**
 * The controls a learner may use in a challenge.
 *
 * A challenge names the controls it allows, so a challenge can ask for a decision the learner is
 * actually able to make. A control that is not named is not available.
 */
export const CHALLENGE_CONTROLS = [
  "provider-order",
  "provider-enablement",
  "seed",
  "retry-policy",
  "circuit-breaker",
  "provider-profile",
] as const;

export type ChallengeControl = (typeof CHALLENGE_CONTROLS)[number];

/** One provider's place in a challenge's route. */
export interface ChallengeRouteEntry {
  providerId: string;
  enabled: boolean;
  priority: number;
  /** The behavior profile the challenge starts with, when it differs from the catalog's. */
  behavior?: ProviderBehaviorProfile;
}

/**
 * One outcome of a challenge.
 *
 * The outcome is a description of a finished run: the terminal status, the providers the route
 * attempted in order, the delivery state each attempt reached, and the provider the route ended
 * on. It never describes a decision.
 */
export interface ChallengeOutcome {
  /** The simulated terminal status the run must end in. */
  status: SimulationStatus;
  /** The providers the route must have attempted, in order. */
  attemptedProviderIds: readonly string[];
  /** The delivery state each attempt reached, in the same order as the attempts. */
  attemptStates: readonly DeliveryState[];
  /** The provider the route must end on, when the route reached one. */
  finalProviderId?: string;
  /** What the learner should notice about this outcome. */
  explanation: string;
}

/**
 * The points a run earns.
 *
 * The score rewards the expected outcome more than an acceptable one, and a challenge that has no
 * score awards no points. A challenge can never award points for a run it does not describe.
 */
export interface ChallengeScore {
  /** The points a run that reaches the expected outcome earns. */
  expectedPoints: number;
  /** The points a run that reaches an acceptable outcome earns. */
  acceptablePoints: number;
}

/** One contextual hint. */
export interface ChallengeHint {
  title: string;
  body: string;
}

/**
 * A challenge of the Incident Room.
 *
 * The challenge carries the learning objective, the premise, the starting conditions, the rules
 * the learner needs, the outcomes that count, the trade-off, and the optional score and hints.
 */
export interface Challenge {
  /** The stable identifier of the challenge. */
  id: string;
  /** The version of the challenge's own content, so an old file is never silently reinterpreted. */
  version: string;
  /** The title the interface shows. */
  title: string;
  /** The one idea this challenge teaches. */
  learningObjective: string;
  /** The beginner-friendly situation the learner walks into. */
  premise: string;
  /** The scenario the challenge runs. */
  scenarioId: string;
  /** The seed the challenge starts with, so the run is reproducible. */
  seed: number;
  /** The route the challenge starts with. */
  route: readonly ChallengeRouteEntry[];
  /** The controls the learner may use. */
  availableControls: readonly ChallengeControl[];
  /** The rules of the simulation the learner has to know. */
  simulationRules: readonly string[];
  /** The outcome a good run reaches. */
  expectedOutcome: ChallengeOutcome;
  /** The other outcomes that are still safe. */
  acceptableOutcomes: readonly ChallengeOutcome[];
  /** The trade-off the learner is making. */
  tradeOff: string;
  /** The optional score. */
  score?: ChallengeScore;
  /** The optional hints, in the order the learner should read them. */
  hints?: readonly ChallengeHint[];
  /** The retry policy the challenge starts with. */
  retryPolicy?: ResolvedRetryPolicy;
  /** The circuit-breaker policy the challenge starts with. */
  circuitBreakerPolicy?: ResolvedCircuitBreakerPolicy;
}
