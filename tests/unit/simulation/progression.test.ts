// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { INCIDENT_CHALLENGES, getIncidentChallenge } from "@/lib/simulation/challenges";
import {
  EMPTY_CHALLENGE_PROGRESS,
  recordChallengeCompletion,
  type ChallengeProgress,
} from "@/lib/simulation/challenge-progress";
import { type Mission } from "@/lib/simulation/missions";
import {
  MISSION_XP_LEVEL_FLOORS,
  missionLevelFor,
  missionProgressStates,
  totalMissionXp,
} from "@/lib/simulation/progression";

function withCompletion(
  progress: ChallengeProgress,
  challengeId: string,
  points: number,
): ChallengeProgress {
  const challenge = getIncidentChallenge(challengeId);
  if (!challenge) {
    throw new Error(`The test references the unknown challenge ${challengeId}.`);
  }
  return recordChallengeCompletion(progress, challenge, points);
}

/** A completion whose replay key no longer matches the challenge it was recorded against. */
function withOutdatedCompletion(challengeId: string): ChallengeProgress {
  const progress = withCompletion(EMPTY_CHALLENGE_PROGRESS, challengeId, 100);
  const completion = progress.completions[0];
  if (!completion) {
    throw new Error("The recorded completion is missing.");
  }
  return { completions: [{ ...completion, replayKey: "stale-key" }] };
}

/** The whole campaign as missions, in catalog order. */
function campaign(): Mission[] {
  return INCIDENT_CHALLENGES.map((challenge, index) => ({
    id: `mission-${index + 1}`,
    number: index + 1,
    challengeId: challenge.id,
  }));
}

describe("totalMissionXp", () => {
  it("earns no XP from an empty record", () => {
    expect(totalMissionXp(EMPTY_CHALLENGE_PROGRESS, campaign())).toBe(0);
  });

  it("sums the points of the completed missions", () => {
    const progress = withCompletion(
      withCompletion(EMPTY_CHALLENGE_PROGRESS, "primary-outage", 100),
      "primary-throttle",
      100,
    );

    expect(totalMissionXp(progress, campaign())).toBe(200);
  });

  it("does not count a completion recorded against older challenge content", () => {
    expect(totalMissionXp(withOutdatedCompletion("primary-outage"), campaign())).toBe(0);
  });

  it("rejects a mission that references an unknown challenge", () => {
    expect(() =>
      totalMissionXp(EMPTY_CHALLENGE_PROGRESS, [
        { id: "mission-x", number: 1, challengeId: "no-such-challenge" },
      ]),
    ).toThrow(/unknown challenge/);
  });
});

describe("missionProgressStates", () => {
  it("opens the first mission and locks the rest for a new player", () => {
    const states = missionProgressStates(EMPTY_CHALLENGE_PROGRESS, campaign());

    expect(states.map((state) => state.status)).toEqual(["available", "locked", "locked"]);
  });

  it("opens the next mission only after the previous one is completed", () => {
    const progress = withCompletion(EMPTY_CHALLENGE_PROGRESS, "primary-outage", 100);

    const states = missionProgressStates(progress, campaign());

    expect(states.map((state) => state.status)).toEqual(["completed", "available", "locked"]);
    expect(states[0]?.points).toBe(100);
  });

  it("keeps later missions locked while only an older completion exists", () => {
    const states = missionProgressStates(withOutdatedCompletion("primary-outage"), campaign());

    expect(states.map((state) => state.status)).toEqual(["outdated", "locked", "locked"]);
  });

  it("reports the points of a recorded completion", () => {
    const progress = withCompletion(EMPTY_CHALLENGE_PROGRESS, "primary-outage", 100);

    const states = missionProgressStates(progress, campaign());

    expect(states[0]).toEqual({ status: "completed", points: 100 });
  });

  it("rejects a mission that references an unknown challenge", () => {
    expect(() =>
      missionProgressStates(EMPTY_CHALLENGE_PROGRESS, [
        { id: "mission-x", number: 1, challengeId: "no-such-challenge" },
      ]),
    ).toThrow(/unknown challenge/);
  });
});

describe("missionLevelFor", () => {
  it("starts at level 1 with 0 XP", () => {
    expect(missionLevelFor(0)).toEqual({ level: 1, floorXp: 0, nextFloorXp: 100 });
  });

  it("keeps level 1 below the next floor", () => {
    expect(missionLevelFor(99).level).toBe(1);
  });

  it("reaches each floor exactly at its XP", () => {
    expect(missionLevelFor(100)).toEqual({ level: 2, floorXp: 100, nextFloorXp: 200 });
    expect(missionLevelFor(200)).toEqual({ level: 3, floorXp: 200, nextFloorXp: 300 });
  });

  it("stops at the top level beyond the last floor", () => {
    expect(missionLevelFor(300)).toEqual({ level: 4, floorXp: 300, nextFloorXp: null });
    expect(missionLevelFor(1000)).toEqual({ level: 4, floorXp: 300, nextFloorXp: null });
  });

  it("treats an unusable total as no XP", () => {
    expect(missionLevelFor(-5)).toEqual({ level: 1, floorXp: 0, nextFloorXp: 100 });
    expect(missionLevelFor(Number.NaN)).toEqual({ level: 1, floorXp: 0, nextFloorXp: 100 });
  });

  it("declares ascending floors starting at zero", () => {
    expect(MISSION_XP_LEVEL_FLOORS[0]).toBe(0);
    for (let index = 1; index < MISSION_XP_LEVEL_FLOORS.length; index += 1) {
      const previous = MISSION_XP_LEVEL_FLOORS[index - 1];
      const current = MISSION_XP_LEVEL_FLOORS[index];
      expect(current).toBeGreaterThan(previous ?? 0);
    }
  });
});
