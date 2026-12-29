// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The browser-local challenge progress.
 *
 * The record holds which challenges the learner completed and the points those runs earned. It
 * carries no recipient, no message, and no credential. The stored record is untrusted input, so it
 * is read through the versioned document format, and a record that cannot be read is reported
 * instead of being silently replaced.
 */

import { SimulationDocumentError } from "@/lib/simulation/document";
import {
  MAX_CHALLENGE_COMPLETIONS,
  parseChallengeProgress,
  serializeChallengeProgress,
} from "@/lib/simulation/challenge-progress-format";
import type { ChallengeProgress } from "@/lib/simulation/challenge-progress";

export const CHALLENGE_PROGRESS_STORAGE_KEY = "mail-chemistry.progress.v1";

/** The largest progress this build accepts, in characters. */
export const MAX_CHALLENGE_PROGRESS_LENGTH = 16_000;

/** What the browser holds. */
export interface ChallengeProgressRead {
  progress: ChallengeProgress;
  /** Whether a stored record existed but could not be read. */
  unreadable: boolean;
}

export function readChallengeProgress(storage: Storage): ChallengeProgressRead {
  let raw: string | null;
  try {
    raw = storage.getItem(CHALLENGE_PROGRESS_STORAGE_KEY);
  } catch {
    return { progress: { completions: [] }, unreadable: true };
  }

  if (raw === null) {
    return { progress: { completions: [] }, unreadable: false };
  }
  if (raw.length === 0 || raw.length > MAX_CHALLENGE_PROGRESS_LENGTH) {
    return { progress: { completions: [] }, unreadable: true };
  }

  try {
    return { progress: parseChallengeProgress(raw), unreadable: false };
  } catch (error: unknown) {
    if (error instanceof SimulationDocumentError) {
      return { progress: { completions: [] }, unreadable: true };
    }
    throw error;
  }
}

export function writeChallengeProgress(storage: Storage, progress: ChallengeProgress): boolean {
  try {
    const document = serializeChallengeProgress({
      completions: progress.completions.slice(0, MAX_CHALLENGE_COMPLETIONS),
    });
    const raw = JSON.stringify(document);
    if (raw.length > MAX_CHALLENGE_PROGRESS_LENGTH) {
      return false;
    }
    storage.setItem(CHALLENGE_PROGRESS_STORAGE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

export function clearChallengeProgress(storage: Storage): boolean {
  try {
    storage.removeItem(CHALLENGE_PROGRESS_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
