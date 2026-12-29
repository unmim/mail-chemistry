// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

"use client";

/**
 * The active challenge of the Incident Room.
 *
 * The hook owns which challenge is running and how the last run scored against it. Starting a
 * challenge replaces the route, the scenario, the seed, and the policies, so the run it produces is
 * exactly the run the challenge describes.
 *
 * The evaluation reads the engine's own result. It never re-derives a decision or a delivery
 * state, so the score can only report what the engine already decided.
 */

import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { applyChallengeToProviders } from "@/lib/simulation/challenge-apply";
import { evaluateChallenge, type ChallengeEvaluation } from "@/lib/simulation/challenge-outcome";
import { getIncidentChallenge } from "@/lib/simulation/challenges";
import type { Challenge, ChallengeControl } from "@/lib/simulation/challenge";
import type { ProviderConfig, SimulationResult } from "@/lib/simulation/types";

/**
 * The controls that live behind the advanced mode.
 *
 * A challenge that allows one of them has to reveal the advanced mode, or the interface would
 * offer a control the learner cannot reach.
 */
const ADVANCED_CONTROLS: readonly ChallengeControl[] = [
  "seed",
  "retry-policy",
  "circuit-breaker",
  "provider-profile",
];

export interface IncidentChallengeOptions {
  /** Replaces the playground's route. */
  setProviders: Dispatch<SetStateAction<ProviderConfig[]>>;
  /** Replaces the playground's scenario. */
  setScenarioId: Dispatch<SetStateAction<string>>;
  /** Restores the seed control to the challenge's seed. */
  restoreSeed: (seed: number) => void;
  /** Applies the challenge's retry and circuit-breaker policies, or the defaults when it pins none. */
  applyPolicies: (challenge: Challenge) => void;
  /** Reveals the advanced controls. */
  revealAdvancedControls: () => void;
  /** Discards the previous result, because the configuration changed. */
  invalidate: () => void;
}

export interface IncidentChallengeState {
  /** The challenge that is running, or `null` when the Incident Room is closed. */
  activeChallenge: Challenge | null;
  /** The controls the active challenge allows, or `null` when no challenge is running. */
  allowedControls: readonly ChallengeControl[] | null;
  /** How the last run scored against the active challenge, or `null` when there is no run yet. */
  evaluation: ChallengeEvaluation | null;
  /** Starts a challenge and replaces the playground's configuration with its own. */
  startChallenge: (challengeId: string) => void;
  /** Leaves the challenge without changing the playground's configuration. */
  leaveChallenge: () => void;
}

export function useIncidentChallenge(
  result: SimulationResult | null,
  options: IncidentChallengeOptions,
): IncidentChallengeState {
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const {
    setProviders,
    setScenarioId,
    restoreSeed,
    applyPolicies,
    revealAdvancedControls,
    invalidate,
  } = options;

  const activeChallenge = activeChallengeId
    ? (getIncidentChallenge(activeChallengeId) ?? null)
    : null;

  const startChallenge = useCallback(
    (challengeId: string) => {
      const challenge = getIncidentChallenge(challengeId);
      if (!challenge) {
        return;
      }

      setProviders((current) => applyChallengeToProviders(challenge, current));
      setScenarioId(challenge.scenarioId);
      restoreSeed(challenge.seed);
      applyPolicies(challenge);
      if (challenge.availableControls.some((control) => ADVANCED_CONTROLS.includes(control))) {
        revealAdvancedControls();
      }
      setActiveChallengeId(challenge.id);
      invalidate();
    },
    [applyPolicies, invalidate, restoreSeed, revealAdvancedControls, setProviders, setScenarioId],
  );

  const leaveChallenge = useCallback(() => {
    setActiveChallengeId(null);
  }, []);

  const evaluation = useMemo(() => {
    if (!activeChallenge || !result) {
      return null;
    }
    return evaluateChallenge(activeChallenge, result);
  }, [activeChallenge, result]);

  return {
    activeChallenge,
    allowedControls: activeChallenge?.availableControls ?? null,
    evaluation,
    startChallenge,
    leaveChallenge,
  };
}
