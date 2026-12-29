// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The comparison of a recorded run with the outcomes of a challenge.
 *
 * The functions read the engine's own result and compare it with what the challenge describes. They
 * never simulate anything, never re-derive a decision, and never decide whether an outcome was
 * safe: a challenge can only score what the engine already recorded.
 */

import type { Challenge, ChallengeOutcome } from "@/lib/simulation/challenge";
import type { SimulationResult } from "@/lib/simulation/types";

/**
 * Whether two outcomes describe the same run.
 *
 * The comparison uses the status and the attempted sequence, which is what the engine recorded.
 */
export function sameOutcome(left: ChallengeOutcome, right: ChallengeOutcome): boolean {
  return (
    left.status === right.status &&
    left.finalProviderId === right.finalProviderId &&
    left.attemptedProviderIds.length === right.attemptedProviderIds.length &&
    left.attemptedProviderIds.every(
      (providerId, index) => providerId === right.attemptedProviderIds[index],
    ) &&
    left.attemptStates.length === right.attemptStates.length &&
    left.attemptStates.every((state, index) => state === right.attemptStates[index])
  );
}

/**
 * Whether a recorded run reached an outcome.
 *
 * The comparison reads the engine's own result. It never re-derives a decision or a delivery
 * state, so it can only report what the engine already decided.
 */
export function outcomeMatches(outcome: ChallengeOutcome, result: SimulationResult): boolean {
  if (result.status !== outcome.status) {
    return false;
  }

  const attempted = result.attempts.map((attempt) => attempt.providerId);
  if (attempted.length !== outcome.attemptedProviderIds.length) {
    return false;
  }
  if (!attempted.every((providerId, index) => providerId === outcome.attemptedProviderIds[index])) {
    return false;
  }

  const states = result.attempts.map((attempt) => attempt.deliveryState);
  if (states.length !== outcome.attemptStates.length) {
    return false;
  }
  if (!states.every((state, index) => state === outcome.attemptStates[index])) {
    return false;
  }

  return (
    outcome.finalProviderId === undefined || result.finalProviderId === outcome.finalProviderId
  );
}

/** What a run earned in a challenge. */
export interface ChallengeEvaluation {
  /** The outcome the run reached, when it reached one of the challenge's outcomes. */
  outcome: ChallengeOutcome | null;
  /** Whether the run reached the expected outcome. */
  expected: boolean;
  /** The points the run earned. */
  points: number;
  /** The points the run could have earned. */
  maxPoints: number;
}

/**
 * Scores a recorded run against a challenge.
 *
 * The function reads the engine's own result and compares it with the challenge's outcomes. It
 * never simulates anything and never decides whether an outcome was safe.
 */
export function evaluateChallenge(
  challenge: Challenge,
  result: SimulationResult,
): ChallengeEvaluation {
  if (outcomeMatches(challenge.expectedOutcome, result)) {
    return {
      outcome: challenge.expectedOutcome,
      expected: true,
      points: challenge.score?.expectedPoints ?? 0,
      maxPoints: challenge.score?.expectedPoints ?? 0,
    };
  }

  const acceptable = challenge.acceptableOutcomes.find((outcome) =>
    outcomeMatches(outcome, result),
  );
  if (acceptable) {
    return {
      outcome: acceptable,
      expected: false,
      points: challenge.score?.acceptablePoints ?? 0,
      maxPoints: challenge.score?.expectedPoints ?? 0,
    };
  }

  return {
    outcome: null,
    expected: false,
    points: 0,
    maxPoints: challenge.score?.expectedPoints ?? 0,
  };
}
