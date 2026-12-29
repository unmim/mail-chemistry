// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAX_DOCUMENT_DEPTH,
  MAX_DOCUMENT_LENGTH,
  SimulationDocumentError,
} from "@/lib/simulation/document";
import { parseScenario, serializeScenario } from "@/lib/simulation/scenario-format";

const MALICIOUS = path.resolve(import.meta.dirname, "../../fixtures/documents/malicious");

function readFixture(name: string): string {
  return readFileSync(path.join(MALICIOUS, name), "utf8");
}

function scenarioDocumentWith(suffix: string): string {
  return `{"format":"mail-chemistry.scenario","formatVersion":"1.0.0","scenario":{"id":"inline","name":"Inline","description":"Inline fixture.","version":"1.0.0","outcomes":[{"outcome":"delivered","failureCategory":"none","message":"Simulated delivery confirmed."}]${suffix}}}`;
}

describe("malicious document fixtures", () => {
  it("rejects a duplicate top-level key", () => {
    expect(() => parseScenario(readFixture("duplicate-key.json"))).toThrow(
      /more than one "formatVersion" field/,
    );
  });

  it("rejects a duplicate key written with a JSON escape", () => {
    const raw =
      '{"format":"mail-chemistry.scenario","formatVersion":"1.0.0","format\\u0056ersion":"2.0.0","scenario":{"id":"inline","name":"Inline","description":"Inline fixture.","version":"1.0.0","outcomes":[{"outcome":"delivered","failureCategory":"none","message":"Simulated delivery confirmed."}]}}';

    expect(() => parseScenario(raw)).toThrow(/more than one "formatVersion" field/);
  });

  it("rejects a duplicate nested key", () => {
    const raw = scenarioDocumentWith(',"version":"2.0.0"');

    expect(() => parseScenario(raw)).toThrow(/more than one "version" field/);
  });

  it("rejects truncated JSON", () => {
    expect(() => parseScenario(readFixture("truncated.json"))).toThrow(/not valid JSON/);
  });

  it("rejects a future format version", () => {
    expect(() => parseScenario(readFixture("future-version.json"))).toThrow(
      /format version 2\.0\.0/,
    );
  });

  it("rejects a foreign format", () => {
    expect(() => parseScenario(readFixture("wrong-format.json"))).toThrow(
      /not a mail-chemistry\.scenario document/,
    );
  });

  it("rejects an oversized collection", () => {
    expect(() => parseScenario(readFixture("too-many-outcomes.json"))).toThrow(
      /more than the supported 100 entries/,
    );
  });

  it("rejects a document larger than the supported length", () => {
    const raw = `{"format":"mail-chemistry.scenario","padding":"${"x".repeat(MAX_DOCUMENT_LENGTH)}"}`;

    expect(() => parseScenario(raw)).toThrow(/larger than the supported limit/);
  });

  it("rejects nesting deeper than the supported depth", () => {
    const nested = `${"[".repeat(MAX_DOCUMENT_DEPTH)}${"]".repeat(MAX_DOCUMENT_DEPTH)}`;
    const raw = `{"format":"mail-chemistry.scenario","formatVersion":"1.0.0","scenario":${nested}}`;

    expect(() => parseScenario(raw)).toThrow(/nested more than the supported 64 levels/);
  });

  it("drops a prototype-polluting key without touching the prototype", () => {
    const scenario = parseScenario(readFixture("prototype-key.json"));

    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(scenario)).not.toContain("__proto__");
    expect(JSON.stringify(serializeScenario(scenario))).not.toContain("__proto__");
  });

  it("drops placeholder secret and recipient fields instead of keeping them", () => {
    const scenario = parseScenario(readFixture("extra-fields.json"));
    const serialized = JSON.stringify(serializeScenario(scenario));

    expect(scenario.id).toBe("extra-fields");
    expect(serialized).not.toContain("apiKey");
    expect(serialized).not.toContain("placeholder-not-a-credential");
    expect(serialized).not.toContain("recipient");
    expect(serialized).not.toContain("placeholder-message-body");
  });

  it("reports every rejection as a typed document error", () => {
    for (const name of [
      "duplicate-key.json",
      "truncated.json",
      "future-version.json",
      "wrong-format.json",
      "too-many-outcomes.json",
    ]) {
      expect(() => parseScenario(readFixture(name))).toThrow(SimulationDocumentError);
    }
  });
});
