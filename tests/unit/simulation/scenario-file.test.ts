// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_DOCUMENT_LENGTH, SimulationDocumentError } from "@/lib/simulation/document";
import {
  MAX_SCENARIO_FILE_BYTES,
  parseScenarioFile,
  scenarioFileName,
  serializeScenarioFile,
} from "@/lib/simulation/scenario-file";
import { SIMULATION_SCENARIOS } from "@/lib/simulation/scenarios";

const FIXTURES = path.resolve(import.meta.dirname, "../../fixtures/documents");

function readFixture(name: string): string {
  return readFileSync(path.join(FIXTURES, name), "utf8");
}

describe("scenario files", () => {
  it("exports the canonical versioned scenario document", () => {
    const scenario = parseScenarioFile(readFixture("scenario-canonical.json"));
    const text = serializeScenarioFile(scenario);

    expect(text).toBe(readFixture("scenario-canonical.json"));
    expect(parseScenarioFile(text)).toEqual(scenario);
  });

  it("round-trips every catalog scenario through the file boundary", () => {
    for (const scenario of SIMULATION_SCENARIOS) {
      expect(parseScenarioFile(serializeScenarioFile(scenario))).toEqual(scenario);
    }
  });

  it("derives a safe deterministic download name from the scenario id", () => {
    const scenario = parseScenarioFile(readFixture("scenario-canonical.json"));

    expect(scenarioFileName(scenario)).toBe("canonical-fixture.mail-chemistry.scenario.json");
    expect(scenarioFileName({ ...scenario, id: "My Scenario / ../Weird" })).toBe(
      "my-scenario-weird.mail-chemistry.scenario.json",
    );
    expect(scenarioFileName({ ...scenario, id: "---" })).toBe(
      "scenario.mail-chemistry.scenario.json",
    );
  });

  it("rejects malformed, foreign, future, duplicate, and oversized files", () => {
    for (const name of [
      "malicious/truncated.json",
      "malicious/wrong-format.json",
      "malicious/future-version.json",
      "malicious/duplicate-key.json",
      "malicious/too-many-outcomes.json",
    ]) {
      expect(() => parseScenarioFile(readFixture(name))).toThrow(SimulationDocumentError);
    }

    expect(() => parseScenarioFile(`{"padding":"${"x".repeat(MAX_DOCUMENT_LENGTH)}"}`)).toThrow(
      /larger than the supported limit/,
    );
  });

  it("drops placeholder secrets, recipients, and prototype keys from an imported scenario", () => {
    const scenario = parseScenarioFile(readFixture("malicious/extra-fields.json"));
    const serialized = serializeScenarioFile(scenario);

    expect(scenario.id).toBe("extra-fields");
    expect(serialized).not.toContain("apiKey");
    expect(serialized).not.toContain("placeholder-not-a-credential");
    expect(serialized).not.toContain("placeholder-message-body");

    const prototypeScenario = parseScenarioFile(readFixture("malicious/prototype-key.json"));
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(serializeScenarioFile(prototypeScenario)).not.toContain("__proto__");
  });

  it("bounds the file size check to the document limit", () => {
    expect(MAX_SCENARIO_FILE_BYTES).toBe(MAX_DOCUMENT_LENGTH);
  });
});
