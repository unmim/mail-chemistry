// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * Optional scenario export and import.
 *
 * Export writes the active simulated scenario as a canonical versioned document. Import reads a
 * chosen file as untrusted text, checks its size before reading it, and passes it through the
 * strict scenario reader. Nothing is sent to a server and nothing is stored automatically.
 */

import type { ChangeEvent } from "react";
import {
  MAX_SCENARIO_FILE_BYTES,
  parseScenarioFile,
  scenarioFileName,
  serializeScenarioFile,
} from "@/lib/simulation/scenario-file";
import type { SimulationScenario } from "@/lib/simulation/types";

interface ScenarioFilesProps {
  scenario: SimulationScenario | null;
  importDisabled: boolean;
  onImport: (scenario: SimulationScenario) => void;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}

export function ScenarioFiles({
  scenario,
  importDisabled,
  onImport,
  onError,
  onNotice,
}: ScenarioFilesProps) {
  function exportScenario(): void {
    if (!scenario) {
      onError("Choose a scenario before exporting it.");
      return;
    }

    let url: string;
    try {
      const blob = new Blob([serializeScenarioFile(scenario)], { type: "application/json" });
      url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = scenarioFileName(scenario);
      anchor.click();
    } catch {
      onError("The scenario file could not be exported in this browser.");
      return;
    }

    try {
      URL.revokeObjectURL(url);
    } catch {
      // A browser that cannot revoke the temporary URL has already started the download.
    }
    onNotice(`Exported "${scenario.name}" as a scenario file.`);
  }

  async function importScenario(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) {
      return;
    }
    if (file.size > MAX_SCENARIO_FILE_BYTES) {
      onError(
        `The scenario file is too large (${file.size} bytes; the limit is ${MAX_SCENARIO_FILE_BYTES} bytes).`,
      );
      return;
    }

    let raw: string;
    try {
      raw = await file.text();
    } catch {
      onError("The scenario file could not be read.");
      return;
    }

    try {
      onImport(parseScenarioFile(raw));
    } catch (error: unknown) {
      onError(error instanceof Error ? error.message : "The scenario file could not be imported.");
    }
  }

  return (
    <div className="scenario-files">
      <h3>Scenario files</h3>
      <p className="field-help">
        Scenario files stay in this browser. Export writes the active simulated scenario as a
        versioned JSON document, never a recipient, a message body, or a credential. Import reads a
        scenario JSON file as simulated data on this device only and never contacts a server or
        provider.
      </p>

      <label className="field-label" htmlFor="scenario-file-input">
        Import scenario file
      </label>
      <input
        id="scenario-file-input"
        className="scenario-file-input"
        type="file"
        accept=".json,application/json"
        disabled={importDisabled}
        onChange={importScenario}
      />
      <p className="field-help">
        {importDisabled
          ? "A running challenge fixes the scenario, so import is unavailable while it runs."
          : `Choose a mail-chemistry.scenario JSON file. Files larger than ${MAX_SCENARIO_FILE_BYTES} bytes and malformed, oversized, duplicate-key, future-version, or foreign documents are rejected with an error and change nothing.`}
      </p>

      <div className="button-row scenario-file-actions">
        <button
          type="button"
          className="secondary-button"
          disabled={!scenario}
          onClick={exportScenario}
        >
          Export scenario file
        </button>
      </div>
    </div>
  );
}
