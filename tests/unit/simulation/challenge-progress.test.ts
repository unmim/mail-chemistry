// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  challengeCompletionState,
  countCompletedChallenges,
  EMPTY_CHALLENGE_PROGRESS,
  recordChallengeCompletion,
} from "@/lib/simulation/challenge-progress";
import { challengeReplayKey } from "@/lib/simulation/challenge-run";
import { INCIDENT_CHALLENGES } from "@/lib/simulation/challenges";
import type { Challenge } from "@/lib/simulation/challenge";

const primaryOutage = INCIDENT_CHALLENGES[0];
const primaryTimeout = INCIDENT_CHALLENGES[2];

describe("the challenge progress", () => {
  it("records a completed challenge", () => {
    const progress = recordChallengeCompletion(EMPTY_CHALLENGE_PROGRESS, primaryOutage, 100);

    expect(progress.completions).toHaveLength(1);
    expect(progress.completions[0]?.challengeId).toBe("primary-outage");
    expect(progress.completions[0]?.points).toBe(100);
  });

  it("keeps the better run when a challenge is solved again", () => {
    const first = recordChallengeCompletion(EMPTY_CHALLENGE_PROGRESS, primaryOutage, 100);
    const second = recordChallengeCompletion(first, primaryOutage, 50);

    expect(second.completions).toHaveLength(1);
    expect(second.completions[0]?.points).toBe(100);
  });

  it("replaces a completion with a better one", () => {
    const first = recordChallengeCompletion(EMPTY_CHALLENGE_PROGRESS, primaryOutage, 50);
    const second = recordChallengeCompletion(first, primaryOutage, 100);

    expect(second.completions).toHaveLength(1);
    expect(second.completions[0]?.points).toBe(100);
  });

  it("orders the completions by challenge id", () => {
    const first = recordChallengeCompletion(EMPTY_CHALLENGE_PROGRESS, primaryTimeout, 100);
    const second = recordChallengeCompletion(first, primaryOutage, 100);

    expect(second.completions.map((completion) => completion.challengeId)).toEqual([
      "primary-outage",
      "primary-timeout",
    ]);
  });

  it("reports a challenge that was never completed", () => {
    expect(challengeCompletionState(EMPTY_CHALLENGE_PROGRESS, primaryOutage)).toEqual({
      status: "not-completed",
      points: null,
    });
  });

  it("reports a completed challenge with the points it earned", () => {
    const progress = recordChallengeCompletion(EMPTY_CHALLENGE_PROGRESS, primaryOutage, 100);

    expect(challengeCompletionState(progress, primaryOutage)).toEqual({
      status: "completed",
      points: 100,
    });
  });

  it("reports a completion as outdated when the challenge changed", () => {
    const progress = recordChallengeCompletion(EMPTY_CHALLENGE_PROGRESS, primaryOutage, 100);
    const changed: Challenge = {
      ...primaryOutage,
      seed: primaryOutage.seed + 1,
    };

    expect(challengeCompletionState(progress, changed)).toEqual({
      status: "outdated",
      points: 100,
    });
  });

  it("counts only the challenges completed against their current content", () => {
    const progress = recordChallengeCompletion(EMPTY_CHALLENGE_PROGRESS, primaryOutage, 100);

    expect(countCompletedChallenges(progress, INCIDENT_CHALLENGES)).toBe(1);
  });

  it("does not count an outdated completion as done", () => {
    const progress = recordChallengeCompletion(EMPTY_CHALLENGE_PROGRESS, primaryOutage, 100);
    const changed: Challenge = { ...primaryOutage, seed: primaryOutage.seed + 1 };

    expect(countCompletedChallenges(progress, [changed])).toBe(0);
  });

  it("keeps the replay key of the configuration that produced the run", () => {
    const progress = recordChallengeCompletion(EMPTY_CHALLENGE_PROGRESS, primaryOutage, 100);

    expect(progress.completions[0]?.replayKey).toBe(challengeReplayKey(primaryOutage));
  });
});
