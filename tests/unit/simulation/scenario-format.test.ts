// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  SCENARIO_DOCUMENT_FORMAT,
  SCENARIO_FORMAT_VERSION,
  SimulationDocumentError,
} from "@/lib/simulation/document";
import { parseScenario, serializeScenario } from "@/lib/simulation/scenario-format";
import { getSimulationScenario } from "@/lib/simulation/scenarios";
import type { SimulationScenario } from "@/lib/simulation/types";

function getScenario(id: string): SimulationScenario {
  const scenario = getSimulationScenario(id);
  if (!scenario) {
    throw new Error(`Missing test scenario: ${id}`);
  }
  return scenario;
}

function documentFor(scenario: unknown): string {
  return JSON.stringify({
    format: SCENARIO_DOCUMENT_FORMAT,
    formatVersion: SCENARIO_FORMAT_VERSION,
    scenario,
  });
}

describe("serializeScenario", () => {
  it("wraps the scenario in a versioned document", () => {
    const scenario = getScenario("primary-success");
    const document = serializeScenario(scenario);

    expect(document.format).toBe(SCENARIO_DOCUMENT_FORMAT);
    expect(document.formatVersion).toBe(SCENARIO_FORMAT_VERSION);
    expect(document.scenario).toEqual(scenario);
  });

  it("refuses to serialize an invalid scenario", () => {
    const invalid: SimulationScenario = {
      id: "broken",
      name: "Broken",
      description: "A scenario with an impossible outcome.",
      version: "1.0.0",
      outcomes: [
        {
          outcome: "delivered",
          failureCategory: "timeout",
          message: "A confirmed delivery cannot time out.",
        },
      ],
    };

    expect(() => serializeScenario(invalid)).toThrow(SimulationDocumentError);
  });

  it("writes a canonical scenario that drops unknown fields", () => {
    const scenario = {
      ...getScenario("primary-success"),
      unexpected: "ignored",
    } as unknown as SimulationScenario;

    const document = serializeScenario(scenario);

    expect(document.scenario).toEqual(getScenario("primary-success"));
  });
});

describe("parseScenario", () => {
  it("reads a scenario back unchanged", () => {
    const scenario = getScenario("fallback-success");
    const raw = JSON.stringify(serializeScenario(scenario));

    expect(parseScenario(raw)).toEqual(scenario);
  });

  it("reads a behavior-resolved scenario back unchanged", () => {
    const scenario = getScenario("provider-behavior");
    const raw = JSON.stringify(serializeScenario(scenario));

    expect(parseScenario(raw)).toEqual(scenario);
  });

  it("reads the weights and the alternatives of a scenario", () => {
    const scenario = getScenario("primary-flaky");
    const raw = JSON.stringify(serializeScenario(scenario));

    expect(parseScenario(raw)).toEqual(scenario);
  });

  it("rejects a document that is not valid JSON", () => {
    expect(() => parseScenario("not json")).toThrow(/not valid JSON/);
  });

  it("rejects an empty document", () => {
    expect(() => parseScenario("")).toThrow(/empty/);
  });

  it("rejects a document of another format", () => {
    const raw = JSON.stringify({
      format: "mail-chemistry.result",
      formatVersion: SCENARIO_FORMAT_VERSION,
      scenario: {},
    });

    expect(() => parseScenario(raw)).toThrow(/not a mail-chemistry.scenario document/);
  });

  it("rejects an unsupported format version", () => {
    const raw = JSON.stringify({
      format: SCENARIO_DOCUMENT_FORMAT,
      formatVersion: "9.0.0",
      scenario: {},
    });

    expect(() => parseScenario(raw)).toThrow(/format version 9.0.0/);
  });

  it("rejects a document without a scenario", () => {
    const raw = JSON.stringify({
      format: SCENARIO_DOCUMENT_FORMAT,
      formatVersion: SCENARIO_FORMAT_VERSION,
    });

    expect(() => parseScenario(raw)).toThrow(/no scenario/);
  });

  it("rejects an unknown outcome value", () => {
    const raw = documentFor({
      id: "broken",
      name: "Broken",
      description: "A scenario with an unknown outcome.",
      version: "1.0.0",
      outcomes: [
        {
          outcome: "teleported",
          failureCategory: "network",
          message: "The message was teleported.",
        },
      ],
    });

    expect(() => parseScenario(raw)).toThrow(/must be one of/);
  });

  it("rejects an outcome whose failure category does not fit", () => {
    const raw = documentFor({
      id: "broken",
      name: "Broken",
      description: "A scenario with an impossible outcome.",
      version: "1.0.0",
      outcomes: [
        {
          outcome: "delivered",
          failureCategory: "timeout",
          message: "A confirmed delivery cannot time out.",
        },
      ],
    });

    expect(() => parseScenario(raw)).toThrow(/incompatible failure category/);
  });

  it("rejects an unknown behavior step", () => {
    const raw = documentFor({
      id: "broken",
      name: "Broken",
      description: "A scenario with an unknown resolver.",
      version: "1.0.0",
      outcomes: [{ resolve: "provider-magic" }],
    });

    expect(() => parseScenario(raw)).toThrow(/must be one of/);
  });

  it("rejects a message that is longer than the supported limit", () => {
    const raw = documentFor({
      id: "broken",
      name: "Broken",
      description: "A scenario with a very long message.",
      version: "1.0.0",
      outcomes: [
        {
          outcome: "rejected",
          failureCategory: "network",
          message: "x".repeat(2_001),
        },
      ],
    });

    expect(() => parseScenario(raw)).toThrow(/longer than the supported/);
  });

  it("rejects a scenario with too many outcomes", () => {
    const outcomes = Array.from({ length: 101 }, () => ({
      outcome: "rejected",
      failureCategory: "network",
      message: "Simulated network failure before acceptance.",
    }));
    const raw = documentFor({
      id: "broken",
      name: "Broken",
      description: "A scenario with too many outcomes.",
      version: "1.0.0",
      outcomes,
    });

    expect(() => parseScenario(raw)).toThrow(/more than the supported/);
  });

  it("rejects a document that is larger than the supported limit", () => {
    const raw = `{"format":"${SCENARIO_DOCUMENT_FORMAT}","padding":"${"x".repeat(2_000_001)}"}`;

    expect(() => parseScenario(raw)).toThrow(/larger than the supported limit/);
  });

  it("drops the fields it does not know", () => {
    const raw = documentFor({
      id: "custom",
      name: "Custom",
      description: "A scenario with an unknown extra field.",
      version: "1.0.0",
      unexpected: "ignored",
      outcomes: [
        {
          outcome: "rejected",
          failureCategory: "network",
          message: "Simulated network failure before acceptance.",
        },
      ],
    });

    expect(parseScenario(raw)).toEqual({
      id: "custom",
      name: "Custom",
      description: "A scenario with an unknown extra field.",
      version: "1.0.0",
      outcomes: [
        {
          outcome: "rejected",
          failureCategory: "network",
          message: "Simulated network failure before acceptance.",
        },
      ],
    });
  });
});
