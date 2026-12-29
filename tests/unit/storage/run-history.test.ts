// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { beforeEach, describe, expect, it } from "vitest";
import { createDefaultProviderConfigs } from "@/lib/providers/catalog";
import { simulateFailover } from "@/lib/simulation/engine";
import { getSimulationScenario } from "@/lib/simulation/scenarios";
import { createKeptRun, runConfigurationFrom, type KeptRun } from "@/lib/simulation/run-history";
import {
  clearRunHistory,
  readRunHistory,
  RUN_HISTORY_STORAGE_KEY,
  writeRunHistory,
} from "@/lib/storage/run-history";

function keptRun(name = "baseline route"): KeptRun {
  const scenario = getSimulationScenario("fallback-success");
  if (!scenario) {
    throw new Error("Missing test scenario");
  }
  const providers = createDefaultProviderConfigs();
  const result = simulateFailover({ providers, scenario, seed: 1 });
  return createKeptRun(name, runConfigurationFrom(result, providers), result);
}

describe("the browser-local run history", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("reports an empty history when the browser holds nothing", () => {
    const read = readRunHistory(window.localStorage);

    expect(read.runs).toEqual([]);
    expect(read.unreadable).toBe(false);
  });

  it("writes and reads the kept runs", () => {
    const runs = [keptRun("first"), keptRun("second")];

    expect(writeRunHistory(window.localStorage, runs)).toBe(true);
    expect(readRunHistory(window.localStorage).runs).toEqual(runs);
  });

  it("reports a stored record that cannot be read", () => {
    window.localStorage.setItem(RUN_HISTORY_STORAGE_KEY, "not-a-history");

    const read = readRunHistory(window.localStorage);

    expect(read.runs).toEqual([]);
    expect(read.unreadable).toBe(true);
  });

  it("reports an oversized stored record", () => {
    window.localStorage.setItem(RUN_HISTORY_STORAGE_KEY, "x".repeat(512_001));

    expect(readRunHistory(window.localStorage).unreadable).toBe(true);
  });

  it("keeps only its own storage key", () => {
    window.localStorage.setItem("unrelated", "keep");
    writeRunHistory(window.localStorage, [keptRun()]);

    expect(clearRunHistory(window.localStorage)).toBe(true);
    expect(window.localStorage.getItem(RUN_HISTORY_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem("unrelated")).toBe("keep");
  });
});
