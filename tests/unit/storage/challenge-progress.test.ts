// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { beforeEach, describe, expect, it } from "vitest";
import {
  clearChallengeProgress,
  CHALLENGE_PROGRESS_STORAGE_KEY,
  readChallengeProgress,
  writeChallengeProgress,
} from "@/lib/storage/challenge-progress";
import type { ChallengeProgress } from "@/lib/simulation/challenge-progress";

const progress: ChallengeProgress = {
  completions: [
    {
      challengeId: "primary-outage",
      challengeVersion: "1.0.0",
      replayKey: "challenge-abc123",
      points: 100,
    },
  ],
};

describe("the browser-local challenge progress", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("reports an empty progress when the browser holds nothing", () => {
    const read = readChallengeProgress(window.localStorage);

    expect(read.progress.completions).toEqual([]);
    expect(read.unreadable).toBe(false);
  });

  it("writes and reads the completions", () => {
    expect(writeChallengeProgress(window.localStorage, progress)).toBe(true);
    expect(readChallengeProgress(window.localStorage).progress).toEqual(progress);
  });

  it("reports a stored record that cannot be read", () => {
    window.localStorage.setItem(CHALLENGE_PROGRESS_STORAGE_KEY, "not-a-progress");

    const read = readChallengeProgress(window.localStorage);

    expect(read.progress.completions).toEqual([]);
    expect(read.unreadable).toBe(true);
  });

  it("reports an oversized stored record", () => {
    window.localStorage.setItem(CHALLENGE_PROGRESS_STORAGE_KEY, "x".repeat(16_001));

    expect(readChallengeProgress(window.localStorage).unreadable).toBe(true);
  });

  it("keeps only its own storage key", () => {
    window.localStorage.setItem("unrelated", "keep");
    writeChallengeProgress(window.localStorage, progress);

    expect(clearChallengeProgress(window.localStorage)).toBe(true);
    expect(window.localStorage.getItem(CHALLENGE_PROGRESS_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem("unrelated")).toBe("keep");
  });
});
