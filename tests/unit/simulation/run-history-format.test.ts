// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { createDefaultProviderConfigs } from "@/lib/providers/catalog";
import { simulateFailover } from "@/lib/simulation/engine";
import { getSimulationScenario } from "@/lib/simulation/scenarios";
import { SimulationDocumentError } from "@/lib/simulation/document";
import {
  parseRunHistory,
  RUN_HISTORY_DOCUMENT_FORMAT,
  RUN_HISTORY_FORMAT_VERSION,
  serializeRunHistory,
} from "@/lib/simulation/run-history-format";
import { createKeptRun, runConfigurationFrom, type KeptRun } from "@/lib/simulation/run-history";

function keptRun(name = "baseline route"): KeptRun {
  const scenario = getSimulationScenario("fallback-success");
  if (!scenario) {
    throw new Error("Missing test scenario");
  }
  const providers = createDefaultProviderConfigs();
  const result = simulateFailover({ providers, scenario, seed: 1 });
  return createKeptRun(name, runConfigurationFrom(result, providers), result);
}

function documentFor(history: unknown): string {
  return JSON.stringify({
    format: RUN_HISTORY_DOCUMENT_FORMAT,
    formatVersion: RUN_HISTORY_FORMAT_VERSION,
    history,
  });
}

describe("serializeRunHistory", () => {
  it("wraps the kept runs in a versioned document", () => {
    const document = serializeRunHistory([keptRun()]);

    expect(document.format).toBe(RUN_HISTORY_DOCUMENT_FORMAT);
    expect(document.formatVersion).toBe(RUN_HISTORY_FORMAT_VERSION);
    expect(document.history.runs).toHaveLength(1);
  });

  it("writes the same document for the same runs", () => {
    const first = JSON.stringify(serializeRunHistory([keptRun()]));
    const second = JSON.stringify(serializeRunHistory([keptRun()]));

    expect(first).toBe(second);
  });

  it("refuses to serialize a run that does not match the format", () => {
    const run = keptRun();
    const broken = {
      ...run,
      result: { ...run.result, status: "simulated-teleported" },
    } as unknown as KeptRun;

    expect(() => serializeRunHistory([broken])).toThrow(SimulationDocumentError);
  });
});

describe("parseRunHistory", () => {
  it("reads the kept runs back unchanged", () => {
    const runs = [keptRun("first"), keptRun("second")];
    const raw = JSON.stringify(serializeRunHistory(runs));

    expect(parseRunHistory(raw)).toEqual(runs);
  });

  it("reads an empty history", () => {
    expect(parseRunHistory(documentFor({ runs: [] }))).toEqual([]);
  });

  it("rejects a document of another format", () => {
    const raw = JSON.stringify({
      format: "mail-chemistry.result",
      formatVersion: RUN_HISTORY_FORMAT_VERSION,
      history: { runs: [] },
    });

    expect(() => parseRunHistory(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects an unsupported format version", () => {
    const raw = JSON.stringify({
      format: RUN_HISTORY_DOCUMENT_FORMAT,
      formatVersion: "9.0.0",
      history: { runs: [] },
    });

    expect(() => parseRunHistory(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects a run with an unusable behavior profile", () => {
    const run = keptRun();
    const broken = {
      ...run,
      configuration: {
        ...run.configuration,
        providers: [
          {
            ...run.configuration.providers[0],
            behavior: { ...run.configuration.providers[0]?.behavior, availability: 5 },
          },
        ],
      },
    };

    expect(() => parseRunHistory(documentFor({ runs: [broken] }))).toThrow(SimulationDocumentError);
  });

  it("rejects a run with an unusable result", () => {
    const run = keptRun();
    const broken = { ...run, result: { ...run.result, seed: "one" } };

    expect(() => parseRunHistory(documentFor({ runs: [broken] }))).toThrow(SimulationDocumentError);
  });
  it("rejects a run with an unknown provider capability", () => {
    const run = keptRun();
    const provider = run.configuration.providers[0];
    const broken = {
      ...run,
      configuration: {
        ...run.configuration,
        providers: [{ ...provider, capabilities: ["teleport"] }],
      },
    };

    expect(() => parseRunHistory(documentFor({ runs: [broken] }))).toThrow(SimulationDocumentError);
  });
});
