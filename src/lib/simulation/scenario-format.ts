// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The versioned scenario document format.
 *
 * A scenario document is a JSON object that names its format and its format version and carries
 * the scenario itself. The version travels with the data, so an old file is never silently
 * reinterpreted as a new one, and every parsed document is validated before it can reach the
 * engine.
 */

import {
  readArray,
  readDocumentPayload,
  readEnum,
  readPositiveNumber,
  readRecord,
  readString,
  SCENARIO_DOCUMENT_FORMAT,
  SCENARIO_FORMAT_VERSION,
  SimulationDocumentError,
} from "@/lib/simulation/document";
import {
  ATTEMPT_OUTCOMES,
  FAILURE_CATEGORIES,
  type ScenarioOutcome,
  type ScenarioOutcomeAlternative,
  type ScenarioStep,
  type SimulationScenario,
} from "@/lib/simulation/types";
import { validateScenarioDefinition } from "@/lib/simulation/validation";

/** The shape of a serialized scenario document. */
export interface ScenarioDocument {
  format: typeof SCENARIO_DOCUMENT_FORMAT;
  formatVersion: string;
  scenario: SimulationScenario;
}

const MAX_OUTCOMES = 100;
const MAX_ALTERNATIVES = 20;
const MAX_ID_LENGTH = 100;
const MAX_NAME_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 2_000;
const MAX_VERSION_LENGTH = 50;
const MAX_MESSAGE_LENGTH = 2_000;

/**
 * Wraps a scenario in its versioned document.
 *
 * The scenario is read back through the strict parser, so the document is canonical: the same
 * scenario always produces the same fields in the same order, unknown fields are dropped, and an
 * invalid scenario produces an explicit error instead of a broken document.
 */
export function serializeScenario(scenario: SimulationScenario): ScenarioDocument {
  const document: ScenarioDocument = {
    format: SCENARIO_DOCUMENT_FORMAT,
    formatVersion: SCENARIO_FORMAT_VERSION,
    scenario,
  };

  try {
    return { ...document, scenario: parseScenario(JSON.stringify(document)) };
  } catch (error: unknown) {
    throw new SimulationDocumentError(
      `The scenario cannot be serialized: ${error instanceof Error ? error.message : "unknown problem"}`,
    );
  }
}

/**
 * Reads a scenario document.
 *
 * The function throws a `SimulationDocumentError` for a malformed, unsupported, or invalid
 * document. It never returns a partially valid scenario.
 */
export function parseScenario(raw: string): SimulationScenario {
  const payload = readDocumentPayload(
    raw,
    SCENARIO_DOCUMENT_FORMAT,
    SCENARIO_FORMAT_VERSION,
    "scenario",
  );

  const scenario: SimulationScenario = {
    id: readString(payload.id, "scenario id", MAX_ID_LENGTH),
    name: readString(payload.name, "scenario name", MAX_NAME_LENGTH),
    description: readString(payload.description, "scenario description", MAX_DESCRIPTION_LENGTH),
    version: readString(payload.version, "scenario version", MAX_VERSION_LENGTH),
    outcomes: readArray(payload.outcomes, "scenario outcomes", MAX_OUTCOMES).map((step, index) =>
      parseScenarioStep(step, `scenario outcome ${index + 1}`),
    ),
  };

  const issues = validateScenarioDefinition(scenario);
  if (issues.length > 0) {
    throw new SimulationDocumentError(
      `The scenario document is not valid: ${issues.join("; ")}`,
      issues,
    );
  }

  return scenario;
}

function parseScenarioStep(value: unknown, label: string): ScenarioStep {
  const step = readRecord(value, label);

  if (step.resolve !== undefined) {
    const resolve = readEnum(step.resolve, `${label} resolve`, ["provider-behavior"] as const);
    return { resolve };
  }

  return parseScenarioOutcome(step, label);
}

function parseScenarioOutcome(value: unknown, label: string): ScenarioOutcome {
  const record = readRecord(value, label);
  const outcome: ScenarioOutcome = {
    outcome: readEnum(record.outcome, `${label} outcome`, ATTEMPT_OUTCOMES),
    failureCategory: readEnum(
      record.failureCategory,
      `${label} failure category`,
      FAILURE_CATEGORIES,
    ),
    message: readString(record.message, `${label} message`, MAX_MESSAGE_LENGTH),
  };

  if (record.weight !== undefined) {
    outcome.weight = readPositiveNumber(record.weight, `${label} weight`);
  }
  if (record.alternatives !== undefined) {
    outcome.alternatives = readArray(
      record.alternatives,
      `${label} alternatives`,
      MAX_ALTERNATIVES,
    ).map((alternative, index) =>
      parseAlternative(alternative, `${label} alternative ${index + 1}`),
    );
  }

  return outcome;
}

function parseAlternative(value: unknown, label: string): ScenarioOutcomeAlternative {
  const record = readRecord(value, label);
  return {
    outcome: readEnum(record.outcome, `${label} outcome`, ATTEMPT_OUTCOMES),
    failureCategory: readEnum(
      record.failureCategory,
      `${label} failure category`,
      FAILURE_CATEGORIES,
    ),
    message: readString(record.message, `${label} message`, MAX_MESSAGE_LENGTH),
    weight: readPositiveNumber(record.weight, `${label} weight`),
  };
}
