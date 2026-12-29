// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The scenario file boundary.
 *
 * An exported scenario is the canonical `mail-chemistry.scenario` document rendered as readable
 * JSON. An imported scenario is untrusted text that must pass the same strict reader as every
 * other document before any of it reaches the engine. The file stays a local data file: it is
 * never evaluated, never sent to a server, and never persisted without an explicit user action.
 */

import { MAX_DOCUMENT_LENGTH, SimulationDocumentError } from "@/lib/simulation/document";
import { parseScenario, serializeScenario } from "@/lib/simulation/scenario-format";
import type { SimulationScenario } from "@/lib/simulation/types";

/**
 * The largest scenario file this build accepts, in bytes.
 *
 * The bytes check runs before the file is read, so a huge file is rejected without loading it
 * into memory. The strict reader still enforces the character limit on the parsed text.
 */
export const MAX_SCENARIO_FILE_BYTES = MAX_DOCUMENT_LENGTH;

/** The canonical text of an exported scenario file. */
export function serializeScenarioFile(scenario: SimulationScenario): string {
  return `${JSON.stringify(serializeScenario(scenario), null, 2)}\n`;
}

/**
 * Reads untrusted scenario file text.
 *
 * Every failure is an explicit `SimulationDocumentError`; the caller never receives a partial
 * scenario, and nothing is substituted for an unacceptable document.
 */
export function parseScenarioFile(raw: string): SimulationScenario {
  try {
    return parseScenario(raw);
  } catch (error: unknown) {
    if (error instanceof SimulationDocumentError) {
      throw error;
    }
    throw new SimulationDocumentError("The scenario file could not be read.");
  }
}

/** A safe, deterministic download name derived from the scenario's id. */
export function scenarioFileName(scenario: SimulationScenario): string {
  const base = scenario.id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "scenario"}.mail-chemistry.scenario.json`;
}
