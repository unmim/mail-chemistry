// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The versioned challenge-progress document format.
 *
 * A challenge-progress document names its format and its format version and carries the completions
 * the learner earned. The version travels with the data, so an old file is never silently
 * reinterpreted as a new one, and every parsed document is validated field by field before it can
 * be read.
 */

import {
  readArray,
  readDocumentPayload,
  readInteger,
  readRecord,
  readString,
  SimulationDocumentError,
} from "@/lib/simulation/document";
import type { ChallengeCompletion, ChallengeProgress } from "@/lib/simulation/challenge-progress";

export const CHALLENGE_PROGRESS_DOCUMENT_FORMAT = "mail-chemistry.challenge-progress";
export const CHALLENGE_PROGRESS_FORMAT_VERSION = "1.0.0";

/** The shape of a serialized challenge-progress document. */
export interface ChallengeProgressDocument {
  format: typeof CHALLENGE_PROGRESS_DOCUMENT_FORMAT;
  formatVersion: string;
  progress: { completions: ChallengeCompletion[] };
}

/** The largest number of completions this build reads and writes. */
export const MAX_CHALLENGE_COMPLETIONS = 64;

const MAX_ID_LENGTH = 100;
const MAX_KEY_LENGTH = 200;
const MAX_POINTS = 1_000_000;

/**
 * Wraps the completions in their versioned document.
 *
 * The completions are read back through the strict parser, so the document is canonical: the same
 * progress always produces the same fields in the same order, and a completion that does not match
 * the format produces an explicit error instead of a broken document.
 */
export function serializeChallengeProgress(progress: ChallengeProgress): ChallengeProgressDocument {
  const document: ChallengeProgressDocument = {
    format: CHALLENGE_PROGRESS_DOCUMENT_FORMAT,
    formatVersion: CHALLENGE_PROGRESS_FORMAT_VERSION,
    progress: { completions: [...progress.completions] },
  };

  try {
    return {
      ...document,
      progress: { completions: parseCompletions(document.progress.completions) },
    };
  } catch (error: unknown) {
    throw new SimulationDocumentError(
      `The challenge progress cannot be serialized: ${error instanceof Error ? error.message : "unknown problem"}`,
    );
  }
}

/**
 * Reads a challenge-progress document.
 *
 * The function throws a `SimulationDocumentError` for a malformed, unsupported, or invalid
 * document. It never returns a partially valid progress.
 */
export function parseChallengeProgress(raw: string): ChallengeProgress {
  const payload = readDocumentPayload(
    raw,
    CHALLENGE_PROGRESS_DOCUMENT_FORMAT,
    CHALLENGE_PROGRESS_FORMAT_VERSION,
    "progress",
  );
  return { completions: parseCompletions(payload.completions) };
}

/** Reads the completions of a document. */
function parseCompletions(value: unknown): ChallengeCompletion[] {
  return readArray(value, "challenge progress completions", MAX_CHALLENGE_COMPLETIONS).map(
    (completion, index) =>
      parseCompletion(completion, `challenge progress completion ${index + 1}`),
  );
}

/** Reads one completion of a document. */
function parseCompletion(value: unknown, label: string): ChallengeCompletion {
  const completion = readRecord(value, label);
  const points = readInteger(completion.points, `${label} points`, 0);

  if (points > MAX_POINTS) {
    throw new SimulationDocumentError(
      `The ${label} points are larger than the supported ${MAX_POINTS}.`,
    );
  }

  return {
    challengeId: readString(completion.challengeId, `${label} challenge id`, MAX_ID_LENGTH),
    challengeVersion: readString(
      completion.challengeVersion,
      `${label} challenge version`,
      MAX_ID_LENGTH,
    ),
    replayKey: readString(completion.replayKey, `${label} replay key`, MAX_KEY_LENGTH),
    points,
  };
}
