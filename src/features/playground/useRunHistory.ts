// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

"use client";

/**
 * The named runs the user kept.
 *
 * The hook owns the kept runs and the two runs that are selected for a comparison. The history is
 * stored in the browser through the storage abstraction, and the stored record is read as
 * untrusted input.
 */

import { useCallback, useEffect, useState } from "react";
import {
  createKeptRun,
  isValidRunName,
  MAX_RUN_NAME_LENGTH,
  type KeptRun,
  type RunConfiguration,
} from "@/lib/simulation/run-history";
import {
  clearRunHistory,
  MAX_KEPT_RUNS,
  readRunHistory,
  writeRunHistory,
} from "@/lib/storage/run-history";
import type { SimulationResult } from "@/lib/simulation/types";

export interface RunHistoryControls {
  /** The kept runs, newest first. */
  runs: readonly KeptRun[];
  /** The identifiers of the runs selected for a comparison, oldest selection first. */
  selectedIds: readonly string[];
  /** The two selected runs, when exactly two are selected. */
  selectedRuns: readonly KeptRun[];
  /** A problem with the stored history, when the browser held one that could not be read. */
  storageNotice: string | null;
  /** Keeps a run under a name. Reports why a run could not be kept. */
  keep: (
    name: string,
    configuration: RunConfiguration,
    result: SimulationResult,
  ) => { ok: true } | { ok: false; message: string };
  /** Removes a kept run. */
  remove: (id: string) => void;
  /** Removes every kept run. */
  clear: () => void;
  /** Selects or unselects a run for the comparison. */
  toggleSelection: (id: string) => void;
}

export function useRunHistory(): RunHistoryControls {
  const [runs, setRuns] = useState<KeptRun[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const read = readRunHistory(window.localStorage);
    setRuns(read.runs);
    if (read.unreadable) {
      setStorageNotice("The saved run history could not be read and was ignored.");
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) {
      return;
    }
    if (runs.length === 0) {
      // An empty history leaves nothing behind in the browser.
      clearRunHistory(window.localStorage);
      return;
    }
    if (!writeRunHistory(window.localStorage, runs)) {
      setStorageNotice("The run history could not be saved in this browser.");
    }
  }, [loaded, runs]);

  const keep = useCallback(
    (
      name: string,
      configuration: RunConfiguration,
      result: SimulationResult,
    ): { ok: true } | { ok: false; message: string } => {
      const trimmed = name.trim();
      if (!isValidRunName(trimmed)) {
        return {
          ok: false,
          message: `Give the run a name of 1 to ${MAX_RUN_NAME_LENGTH} characters.`,
        };
      }

      const run = createKeptRun(trimmed, configuration, result);
      setRuns((current) =>
        [run, ...current.filter((existing) => existing.id !== run.id)].slice(0, MAX_KEPT_RUNS),
      );
      setSelectedIds((current) => current.filter((id) => id !== run.id));
      return { ok: true };
    },
    [],
  );

  const remove = useCallback((id: string) => {
    setRuns((current) => current.filter((run) => run.id !== id));
    setSelectedIds((current) => current.filter((selected) => selected !== id));
  }, []);

  const clear = useCallback(() => {
    setRuns([]);
    setSelectedIds([]);
  }, []);

  const toggleSelection = useCallback((id: string) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selected) => selected !== id)
        : [...current, id].slice(-2),
    );
  }, []);

  const selectedRuns = selectedIds
    .map((id) => runs.find((run) => run.id === id))
    .filter((run): run is KeptRun => run !== undefined);

  return {
    runs,
    selectedIds,
    selectedRuns,
    storageNotice,
    keep,
    remove,
    clear,
    toggleSelection,
  };
}
