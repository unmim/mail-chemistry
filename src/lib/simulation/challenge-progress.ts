// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The progression of the Incident Room.
 *
 * A completion is a record of what already happened: the challenge that was solved, the version of
 * its content at the time, the replay key of its configuration, and the points the run earned. It
 * is never a new rule — it describes a run the engine already produced, and it holds no recipient,
 * no message, and no credential.
 *
 * The replay key is what makes a completion replayable. It names the challenge's exact
 * configuration, so replaying the same challenge reproduces the same run. A completion whose key no
 * longer matches the challenge is reported as outdated instead of quietly counting as done.
 */

import type { Challenge } from "@/lib/simulation/challenge";
import { challengeReplayKey } from "@/lib/simulation/challenge-run";

/** One challenge the learner completed. */
export interface ChallengeCompletion {
  /** The challenge that was completed. */
  challengeId: string;
  /** The version of the challenge's content at the time of the run. */
  challengeVersion: string;
  /** The replay key of the configuration the run used. */
  replayKey: string;
  /** The points the run earned. */
  points: number;
}

/** Every completion the browser holds. */
export interface ChallengeProgress {
  completions: readonly ChallengeCompletion[];
}

/** How a challenge stands against the recorded progress. */
export type ChallengeCompletionStatus = "not-completed" | "completed" | "outdated";

/** What the progress says about one challenge. */
export interface ChallengeCompletionState {
  /** Whether the challenge is still to do, done, or done against older content. */
  status: ChallengeCompletionStatus;
  /** The points the completed run earned, when there was one. */
  points: number | null;
}

/** The progress of a learner who has not completed anything yet. */
export const EMPTY_CHALLENGE_PROGRESS: ChallengeProgress = { completions: [] };

/**
 * Records a completed run.
 *
 * The function keeps the better of the two runs when a challenge is solved again, replaces a
 * completion that was recorded against older content, and orders the completions by challenge id so
 * the record is canonical.
 */
export function recordChallengeCompletion(
  progress: ChallengeProgress,
  challenge: Challenge,
  points: number,
): ChallengeProgress {
  const existing = progress.completions.find(
    (completion) => completion.challengeId === challenge.id,
  );
  if (existing && existing.points > points) {
    // The better run stays on record.
    return progress;
  }

  const completion: ChallengeCompletion = {
    challengeId: challenge.id,
    challengeVersion: challenge.version,
    replayKey: challengeReplayKey(challenge),
    points,
  };

  const kept = progress.completions.filter((other) => other.challengeId !== challenge.id);

  return { completions: [...kept, completion].sort(byChallengeId) };
}

/**
 * Reports how a challenge stands against the recorded progress.
 *
 * A completion counts as done only when it was recorded against the challenge's current
 * configuration. Otherwise it is outdated: the challenge changed after the learner solved it.
 */
export function challengeCompletionState(
  progress: ChallengeProgress,
  challenge: Challenge,
): ChallengeCompletionState {
  const completion = progress.completions.find((existing) => existing.challengeId === challenge.id);

  if (!completion) {
    return { status: "not-completed", points: null };
  }

  if (completion.replayKey !== challengeReplayKey(challenge)) {
    return { status: "outdated", points: completion.points };
  }

  return { status: "completed", points: completion.points };
}

/** Counts the challenges that are completed against their current content. */
export function countCompletedChallenges(
  progress: ChallengeProgress,
  challenges: readonly Challenge[],
): number {
  return challenges.filter(
    (challenge) => challengeCompletionState(progress, challenge).status === "completed",
  ).length;
}

/** Orders two completions by their challenge id. */
function byChallengeId(left: ChallengeCompletion, right: ChallengeCompletion): number {
  return left.challengeId.localeCompare(right.challengeId);
}
