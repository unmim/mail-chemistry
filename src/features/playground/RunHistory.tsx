// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The named run history.
 *
 * The panel keeps the run on screen under a name, lists the runs that were kept, and lets the user
 * replay one of them or compare two of them side by side.
 */

import { useState } from "react";
import { STATUS_LABELS } from "@/features/playground/run-labels";
import { RunComparison } from "@/features/playground/RunComparison";
import { MAX_RUN_NAME_LENGTH, type KeptRun } from "@/lib/simulation/run-history";

interface RunHistoryProps {
  runs: readonly KeptRun[];
  selectedIds: readonly string[];
  /** Whether a run is on screen and can therefore be kept. */
  hasResult: boolean;
  /** Keeps the run on screen under a name. Reports whether the run was kept. */
  onKeep: (name: string) => boolean;
  onReplay: (run: KeptRun) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onToggleSelection: (id: string) => void;
}

export function RunHistory({
  runs,
  selectedIds,
  hasResult,
  onKeep,
  onReplay,
  onRemove,
  onClear,
  onToggleSelection,
}: RunHistoryProps) {
  const [name, setName] = useState("");
  const selected = selectedIds
    .map((id) => runs.find((run) => run.id === id))
    .filter((run): run is KeptRun => run !== undefined);
  const [first, second] = selected;

  return (
    <section className="panel" aria-labelledby="run-history-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">History</p>
          <h2 id="run-history-heading">Named runs</h2>
        </div>
        <span className="count-badge">{runs.length} kept</span>
      </div>
      <p className="panel-intro">
        Keep a run under a name to replay it later and to compare two runs side by side. Kept runs
        live only in this browser&apos;s same-origin local storage. Each one holds the simulated
        result and the configuration that produced it — never a recipient, a message, or a
        credential. Remove a run to delete it, or clear every kept run at once.
      </p>

      <div className="scenario-controls">
        <label className="field-label" htmlFor="run-name">
          Run name
        </label>
        <input
          id="run-name"
          className="seed-input"
          type="text"
          maxLength={MAX_RUN_NAME_LENGTH}
          value={name}
          placeholder="For example: baseline route"
          onChange={(event) => setName(event.target.value)}
        />
        <button
          type="button"
          className="secondary-button"
          disabled={!hasResult}
          onClick={() => {
            // The name stays in the field when the run could not be kept, so the user can fix it.
            if (onKeep(name)) {
              setName("");
            }
          }}
        >
          Keep this run
        </button>
        {!hasResult ? (
          <p className="field-help">Run a simulation first, then keep the result under a name.</p>
        ) : null}
      </div>

      {runs.length === 0 ? (
        <p className="muted-message">No run has been kept yet.</p>
      ) : (
        <>
          <ul className="run-history-list" aria-label="Kept runs">
            {runs.map((run) => (
              <li className="run-history-entry" key={run.id}>
                <div className="run-history-title">
                  <h3>{run.name}</h3>
                  <span className="simulation-chip">Simulated</span>
                </div>
                <p className="run-history-facts">
                  {STATUS_LABELS[run.result.status]} · seed {run.result.seed} ·{" "}
                  {run.result.attempts.length}{" "}
                  {run.result.attempts.length === 1 ? "attempt" : "attempts"} ·{" "}
                  {run.result.totalLatencyMs} ms
                </p>
                <div className="run-history-actions">
                  <label className="toggle-label">
                    <input
                      type="checkbox"
                      aria-label={`Compare ${run.name}`}
                      checked={selectedIds.includes(run.id)}
                      onChange={() => onToggleSelection(run.id)}
                    />
                    <span>Compare</span>
                  </label>
                  <button
                    type="button"
                    className="secondary-button"
                    aria-label={`Replay ${run.name}`}
                    onClick={() => onReplay(run)}
                  >
                    Replay
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    aria-label={`Remove ${run.name}`}
                    onClick={() => onRemove(run.id)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="text-button" onClick={onClear}>
            Clear all kept runs
          </button>
        </>
      )}

      {first && second ? <RunComparison left={first} right={second} /> : null}
    </section>
  );
}
