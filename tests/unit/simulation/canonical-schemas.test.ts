// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createDefaultProviderConfigs } from "@/lib/providers/catalog";
import { simulateFailover } from "@/lib/simulation/engine";
import {
  RESULT_DOCUMENT_FORMAT,
  RESULT_FORMAT_VERSION,
  SCENARIO_DOCUMENT_FORMAT,
  SCENARIO_FORMAT_VERSION,
  SimulationDocumentError,
} from "@/lib/simulation/document";
import { parseResult, serializeResult } from "@/lib/simulation/result-format";
import { parseScenario, serializeScenario } from "@/lib/simulation/scenario-format";
import { SIMULATION_SCENARIOS } from "@/lib/simulation/scenarios";
import type { SimulationResult } from "@/lib/simulation/types";

const FIXTURES = path.resolve(import.meta.dirname, "../../fixtures/documents");

function readFixture(name: string): string {
  return readFileSync(path.join(FIXTURES, name), "utf8");
}

function canonicalJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

describe("the canonical scenario schema", () => {
  it("reads the checked-in fixture and writes it back byte for byte", () => {
    const raw = readFixture("scenario-canonical.json");
    const scenario = parseScenario(raw);

    expect(scenario.id).toBe("canonical-fixture");
    expect(scenario.outcomes).toHaveLength(3);
    expect(canonicalJson(serializeScenario(scenario))).toBe(raw);
  });

  it("accepts every scenario in the catalog through the same canonical schema", () => {
    for (const scenario of SIMULATION_SCENARIOS) {
      const raw = canonicalJson(serializeScenario(scenario));

      expect(parseScenario(raw)).toEqual(scenario);
    }
  });

  it("drops unknown fields before writing a canonical document", () => {
    const raw = readFixture("scenario-canonical.json");
    const parsed = JSON.parse(raw) as { scenario: Record<string, unknown> };
    parsed.scenario.unexpected = "ignored";

    expect(canonicalJson(serializeScenario(parseScenario(JSON.stringify(parsed))))).toBe(raw);
  });

  it("uses only the documented envelope fields", () => {
    const raw = readFixture("scenario-canonical.json");
    const parsed = JSON.parse(raw) as Record<string, unknown>;

    expect(Object.keys(parsed)).toEqual(["format", "formatVersion", "scenario"]);
    expect(parsed.format).toBe(SCENARIO_DOCUMENT_FORMAT);
    expect(parsed.formatVersion).toBe(SCENARIO_FORMAT_VERSION);
  });
});

describe("the canonical run-summary schema", () => {
  it("reads the checked-in fixture and writes it back byte for byte", () => {
    const raw = readFixture("result-canonical.json");
    const result = parseResult(raw);

    expect(result.scenarioId).toBe("canonical-fixture");
    expect(canonicalJson(serializeResult(result))).toBe(raw);
  });

  it("reproduces the fixture from the fixture scenario and the recorded settings", () => {
    const scenario = parseScenario(readFixture("scenario-canonical.json"));
    const expected = parseResult(readFixture("result-canonical.json"));
    const result = simulateFailover({
      providers: createDefaultProviderConfigs(),
      scenario,
      seed: expected.seed,
      retryPolicy: expected.retryPolicy,
      circuitBreakerPolicy: {
        failureThreshold: expected.circuitPolicy.failureThreshold,
        recoveryTimeoutMs: expected.circuitPolicy.recoveryTimeoutMs,
        successThreshold: expected.circuitPolicy.successThreshold,
      },
    });

    expect(result).toEqual(expected);
  });

  it("uses only the documented envelope fields and the top-level result fields", () => {
    const raw = readFixture("result-canonical.json");
    const parsed = JSON.parse(raw) as { format: string; formatVersion: string; result: object };

    expect(Object.keys(parsed)).toEqual(["format", "formatVersion", "result"]);
    expect(parsed.format).toBe(RESULT_DOCUMENT_FORMAT);
    expect(parsed.formatVersion).toBe(RESULT_FORMAT_VERSION);
    expect(Object.keys(parsed.result)).toEqual([
      "status",
      "scenarioId",
      "scenarioVersion",
      "engineVersion",
      "policy",
      "retryPolicy",
      "circuitPolicy",
      "circuits",
      "seed",
      "attempts",
      "events",
      "totalLatencyMs",
      "finalProviderId",
      "reason",
    ]);
  });

  it("records the fractional seeded draw without losing it", () => {
    const result = parseResult(readFixture("result-canonical.json"));
    const completed = result.events.find(
      (event) => event.type === "attempt-completed" && event.randomDraw !== null,
    );

    expect(completed && "randomDraw" in completed ? completed.randomDraw : null).toBeGreaterThan(0);
    expect(completed && "randomDraw" in completed ? completed.randomDraw : null).toBeLessThan(1);
  });

  it("drops unknown fields before writing a canonical record", () => {
    const raw = readFixture("result-canonical.json");
    const parsed = JSON.parse(raw) as { result: Record<string, unknown> };
    parsed.result.unexpected = "ignored";

    expect(canonicalJson(serializeResult(parseResult(JSON.stringify(parsed))))).toBe(raw);
  });
});

describe("the canonical schema rejections", () => {
  it("rejects a truncated fixture", () => {
    const raw = readFixture("result-canonical.json");

    expect(() => parseResult(raw.slice(0, raw.length / 2))).toThrow(SimulationDocumentError);
  });

  it("rejects a scenario fixture relabelled as a result", () => {
    expect(() => parseResult(readFixture("scenario-canonical.json"))).toThrow(
      /not a mail-chemistry.result document/,
    );
  });

  it("rejects a result fixture relabelled as a scenario", () => {
    expect(() => parseScenario(readFixture("result-canonical.json"))).toThrow(
      /not a mail-chemistry.scenario document/,
    );
  });

  it("rejects a future version of the scenario fixture", () => {
    const parsed = JSON.parse(readFixture("scenario-canonical.json")) as Record<string, unknown>;
    parsed.formatVersion = "2.0.0";

    expect(() => parseScenario(JSON.stringify(parsed))).toThrow(/format version 2\.0\.0/);
  });

  it("rejects a future version of the result fixture", () => {
    const parsed = JSON.parse(readFixture("result-canonical.json")) as Record<string, unknown>;
    parsed.formatVersion = "2.0.0";

    expect(() => parseResult(JSON.stringify(parsed))).toThrow(/format version 2\.0\.0/);
  });

  it("ignores prototype-polluting keys instead of copying them into a record", () => {
    const raw = readFixture("result-canonical.json").replace(
      '"result": {',
      '"result": {\n    "__proto__": { "polluted": true },',
    );
    const result: SimulationResult = parseResult(raw);

    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(result)).not.toContain("__proto__");
    expect(canonicalJson(serializeResult(result))).toBe(readFixture("result-canonical.json"));
  });
});
