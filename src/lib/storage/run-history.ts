// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The browser-local run history.
 *
 * The history holds the named runs the user kept: the configuration a run used and the result the
 * engine produced. It never holds a recipient, a message, or a credential. The stored record is
 * untrusted input, so it is read through the versioned document format and a record that cannot be
 * read is reported instead of being silently replaced.
 */

import { SimulationDocumentError } from "@/lib/simulation/document";
import { parseRunHistory, serializeRunHistory } from "@/lib/simulation/run-history-format";
import type { KeptRun } from "@/lib/simulation/run-history";

export const RUN_HISTORY_STORAGE_KEY = "mail-chemistry.runs.v1";

/** The largest history this build accepts, in characters. */
export const MAX_RUN_HISTORY_LENGTH = 512_000;

/** The largest number of kept runs this build stores. */
export const MAX_KEPT_RUNS = 10;

/** What the browser holds. */
export interface RunHistoryRead {
  runs: KeptRun[];
  /** Whether a stored record existed but could not be read. */
  unreadable: boolean;
}

export function readRunHistory(storage: Storage): RunHistoryRead {
  let raw: string | null;
  try {
    raw = storage.getItem(RUN_HISTORY_STORAGE_KEY);
  } catch {
    return { runs: [], unreadable: true };
  }

  if (raw === null) {
    return { runs: [], unreadable: false };
  }
  if (raw.length === 0 || raw.length > MAX_RUN_HISTORY_LENGTH) {
    return { runs: [], unreadable: true };
  }

  try {
    return { runs: parseRunHistory(raw), unreadable: false };
  } catch (error: unknown) {
    if (error instanceof SimulationDocumentError) {
      return { runs: [], unreadable: true };
    }
    throw error;
  }
}

export function writeRunHistory(storage: Storage, runs: readonly KeptRun[]): boolean {
  try {
    const document = serializeRunHistory(runs.slice(0, MAX_KEPT_RUNS));
    const raw = JSON.stringify(document);
    if (raw.length > MAX_RUN_HISTORY_LENGTH) {
      return false;
    }
    storage.setItem(RUN_HISTORY_STORAGE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

export function clearRunHistory(storage: Storage): boolean {
  try {
    storage.removeItem(RUN_HISTORY_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
