// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

"use client";

/**
 * The progression of the Incident Room.
 *
 * The hook owns the completions the learner earned. A run that reaches the expected outcome of its
 * challenge is recorded as a completion, the record is kept in the browser through the storage
 * abstraction, and the stored record is read as untrusted input.
 *
 * The progression only describes what already happened. It never changes a challenge, a run, or
 * the engine's decisions.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  challengeCompletionState,
  countCompletedChallenges,
  EMPTY_CHALLENGE_PROGRESS,
  recordChallengeCompletion,
  type ChallengeCompletionState,
  type ChallengeProgress,
} from "@/lib/simulation/challenge-progress";
import {
  clearChallengeProgress,
  readChallengeProgress,
  writeChallengeProgress,
} from "@/lib/storage/challenge-progress";
import type { Challenge } from "@/lib/simulation/challenge";
import type { ChallengeEvaluation } from "@/lib/simulation/challenge-outcome";
import { INCIDENT_CHALLENGES } from "@/lib/simulation/challenges";

export interface ChallengeProgressControls {
  /** The completions the browser holds. */
  progress: ChallengeProgress;
  /** Reports how a challenge stands against the progress. */
  stateFor: (challenge: Challenge) => ChallengeCompletionState;
  /** The number of challenges completed against their current content. */
  completedCount: number;
  /** A problem with the stored progress, when the browser held one that could not be read. */
  storageNotice: string | null;
  /** Forgets every completion. */
  clear: () => void;
}

export function useChallengeProgress(
  activeChallenge: Challenge | null,
  evaluation: ChallengeEvaluation | null,
): ChallengeProgressControls {
  const [progress, setProgress] = useState<ChallengeProgress>(EMPTY_CHALLENGE_PROGRESS);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const read = readChallengeProgress(window.localStorage);
    setProgress(read.progress);
    if (read.unreadable) {
      setStorageNotice("The saved challenge progress could not be read and was ignored.");
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) {
      return;
    }
    if (progress.completions.length === 0) {
      // An empty progress leaves nothing behind in the browser.
      clearChallengeProgress(window.localStorage);
      return;
    }
    if (!writeChallengeProgress(window.localStorage, progress)) {
      setStorageNotice("The challenge progress could not be saved in this browser.");
    }
  }, [loaded, progress]);

  useEffect(() => {
    if (!activeChallenge || !evaluation || !evaluation.expected) {
      return;
    }
    setProgress((current) => {
      const next = recordChallengeCompletion(current, activeChallenge, evaluation.points);
      return sameProgress(current, next) ? current : next;
    });
  }, [activeChallenge, evaluation]);

  const stateFor = useCallback(
    (challenge: Challenge) => challengeCompletionState(progress, challenge),
    [progress],
  );

  const completedCount = useMemo(
    () => countCompletedChallenges(progress, INCIDENT_CHALLENGES),
    [progress],
  );

  const clear = useCallback(() => {
    setProgress(EMPTY_CHALLENGE_PROGRESS);
  }, []);

  return { progress, stateFor, completedCount, storageNotice, clear };
}

/** Whether two progress records hold the same completions. */
function sameProgress(left: ChallengeProgress, right: ChallengeProgress): boolean {
  if (left.completions.length !== right.completions.length) {
    return false;
  }

  return left.completions.every((completion, index) => {
    const other = right.completions[index];
    return (
      other !== undefined &&
      completion.challengeId === other.challengeId &&
      completion.challengeVersion === other.challengeVersion &&
      completion.replayKey === other.replayKey &&
      completion.points === other.points
    );
  });
}
