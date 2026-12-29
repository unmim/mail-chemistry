// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The Mail-Chemistry progression: XP, level, and mission unlocks.
 *
 * The progression is a pure function of the recorded challenge progress. XP is derived, never
 * stored in a second record: it is the sum of the points of the completions that stand against
 * their current challenge content, so XP cannot drift from what the engine already recorded and
 * clearing the local challenge progress clears the XP with it.
 *
 * A mission stands as completed only when its run reached the challenge's expected outcome against
 * the challenge's current content. An outdated completion is reported, never counted.
 */

import { getIncidentChallenge } from "@/lib/simulation/challenges";
import {
  challengeCompletionState,
  type ChallengeProgress,
} from "@/lib/simulation/challenge-progress";
import { missionChallenge, type Mission } from "@/lib/simulation/missions";

/** How a mission stands against the recorded progress. */
export type MissionStatus = "locked" | "available" | "completed" | "outdated";

/** What the progress says about one mission. */
export interface MissionProgressState {
  /** Whether the mission is locked, open, done, or done against older content. */
  status: MissionStatus;
  /** The points of the recorded completion, when there was one. */
  points: number | null;
}

/**
 * The XP at which each campaign level starts.
 *
 * The floors are declarative so the campaign can grow without changing the rule: level 1 starts at
 * 0 XP, and each further floor opens the next level. With the current catalog the highest level is
 * reached when every mission is completed at its expected outcome.
 */
export const MISSION_XP_LEVEL_FLOORS: readonly number[] = [0, 100, 200, 300];

/** The campaign level an XP total stands on. */
export interface MissionLevel {
  /** The 1-based level. */
  level: number;
  /** The XP at which this level starts. */
  floorXp: number;
  /** The XP at which the next level starts, or `null` at the top level. */
  nextFloorXp: number | null;
}

/**
 * The XP the recorded progress earns across the campaign.
 *
 * Only completions that stand against their current challenge content count. An outdated
 * completion is a record of an older challenge, not XP the campaign still owes.
 */
export function totalMissionXp(progress: ChallengeProgress, missions: readonly Mission[]): number {
  let xp = 0;

  for (const mission of missions) {
    const challenge = missionChallenge(mission);
    if (!challenge) {
      throw new Error(
        `The mission ${mission.id} references the unknown challenge ${mission.challengeId}.`,
      );
    }
    const state = challengeCompletionState(progress, challenge);
    if (state.status === "completed" && state.points !== null) {
      xp += state.points;
    }
  }

  return xp;
}

/**
 * Reports how every mission stands against the recorded progress, in campaign order.
 *
 * The first mission is always open. A later mission opens only when the previous one stands as
 * completed against its current content, so a locked mission can never be reached by keeping an
 * old completion instead of re-running the mission that opens it.
 */
export function missionProgressStates(
  progress: ChallengeProgress,
  missions: readonly Mission[],
): readonly MissionProgressState[] {
  const states: MissionProgressState[] = [];
  let previousCompleted = true;

  for (const mission of missions) {
    const challenge = missionChallenge(mission);
    if (!challenge) {
      throw new Error(
        `The mission ${mission.id} references the unknown challenge ${mission.challengeId}.`,
      );
    }

    const completion = challengeCompletionState(progress, challenge);
    const status: MissionStatus = !previousCompleted
      ? "locked"
      : completion.status === "completed"
        ? "completed"
        : completion.status === "outdated"
          ? "outdated"
          : "available";

    states.push({ status, points: completion.points });
    previousCompleted = status === "completed";
  }

  return states;
}

/**
 * The campaign level an XP total stands on.
 *
 * The level is the last floor the total has reached. An unusable total is treated as 0 XP rather
 * than invented, because the floors cannot rank a value they cannot compare.
 */
export function missionLevelFor(xp: number): MissionLevel {
  const usableXp = Number.isFinite(xp) && xp > 0 ? xp : 0;

  let reached = 0;
  MISSION_XP_LEVEL_FLOORS.forEach((floor, index) => {
    if (usableXp >= floor) {
      reached = index;
    }
  });

  const floorXp = MISSION_XP_LEVEL_FLOORS[reached] ?? 0;
  const nextFloorXp = MISSION_XP_LEVEL_FLOORS[reached + 1] ?? null;

  return { level: reached + 1, floorXp, nextFloorXp };
}
