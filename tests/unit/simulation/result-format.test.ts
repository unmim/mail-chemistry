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
import {
  RESULT_DOCUMENT_FORMAT,
  RESULT_FORMAT_VERSION,
  SimulationDocumentError,
} from "@/lib/simulation/document";
import { parseResult, serializeResult } from "@/lib/simulation/result-format";
import type { SimulationResult } from "@/lib/simulation/types";

function runResult(): SimulationResult {
  const scenario = getSimulationScenario("fallback-success");
  if (!scenario) {
    throw new Error("Missing test scenario");
  }

  return simulateFailover({
    providers: createDefaultProviderConfigs(),
    scenario,
    seed: 1,
    retryPolicy: { maxRetries: 1, backoffMs: 500, jitterMs: 0 },
    circuitBreakerPolicy: { failureThreshold: 2, recoveryTimeoutMs: 1_000, successThreshold: 1 },
  });
}

function documentFor(result: unknown): string {
  return JSON.stringify({
    format: RESULT_DOCUMENT_FORMAT,
    formatVersion: RESULT_FORMAT_VERSION,
    result,
  });
}

describe("serializeResult", () => {
  it("wraps the run record in a versioned document", () => {
    const result = runResult();
    const document = serializeResult(result);

    expect(document.format).toBe(RESULT_DOCUMENT_FORMAT);
    expect(document.formatVersion).toBe(RESULT_FORMAT_VERSION);
    expect(document.result).toEqual(result);
  });

  it("refuses to serialize a record that does not match the format", () => {
    const result = {
      ...runResult(),
      status: "simulated-teleported",
    } as unknown as SimulationResult;

    expect(() => serializeResult(result)).toThrow(SimulationDocumentError);
  });
});

describe("parseResult", () => {
  it("reads a run record back unchanged", () => {
    const result = runResult();
    const raw = JSON.stringify(serializeResult(result));

    expect(parseResult(raw)).toEqual(result);
  });

  it("keeps the empty values of a run without an eligible provider", () => {
    const scenario = getSimulationScenario("primary-success");
    if (!scenario) {
      throw new Error("Missing test scenario");
    }

    const result = simulateFailover({
      providers: createDefaultProviderConfigs().map((provider) => ({
        ...provider,
        enabled: false,
      })),
      scenario,
      seed: 1,
    });
    const raw = JSON.stringify(serializeResult(result));

    expect(parseResult(raw)).toEqual(result);
  });

  it("rejects a document that is not valid JSON", () => {
    expect(() => parseResult("not json")).toThrow(/not valid JSON/);
  });

  it("rejects a document of another format", () => {
    const raw = JSON.stringify({
      format: "mail-chemistry.scenario",
      formatVersion: RESULT_FORMAT_VERSION,
      result: {},
    });

    expect(() => parseResult(raw)).toThrow(/not a mail-chemistry.result document/);
  });

  it("rejects an unsupported format version", () => {
    const raw = JSON.stringify({
      format: RESULT_DOCUMENT_FORMAT,
      formatVersion: "2.0.0",
      result: {},
    });

    expect(() => parseResult(raw)).toThrow(/format version 2.0.0/);
  });

  it("rejects an unknown status", () => {
    const raw = documentFor({ ...runResult(), status: "simulated-teleported" });

    expect(() => parseResult(raw)).toThrow(/must be one of/);
  });

  it("rejects a missing field", () => {
    const { reason: _reason, ...withoutReason } = runResult();
    const raw = documentFor(withoutReason);

    expect(() => parseResult(raw)).toThrow(/result reason must be a string/);
  });

  it("rejects an unknown event type", () => {
    const result = runResult();
    const events = result.events.map((event, index) =>
      index === 0 ? { ...event, type: "simulation-wandered" } : event,
    );
    const raw = documentFor({ ...result, events });

    expect(() => parseResult(raw)).toThrow(/unknown event type/);
  });

  it("rejects a negative number", () => {
    const raw = documentFor({ ...runResult(), totalLatencyMs: -1 });

    expect(() => parseResult(raw)).toThrow(/whole number of at least 0/);
  });

  it("rejects a retry policy that is not a number", () => {
    const result = runResult();
    const raw = documentFor({
      ...result,
      retryPolicy: { ...result.retryPolicy, maxRetries: "two" },
    });

    expect(() => parseResult(raw)).toThrow(/result retry limit must be a whole number/);
  });

  it("rejects an attempt with an unknown delivery state", () => {
    const result = runResult();
    const attempts = result.attempts.map((attempt, index) =>
      index === 0 ? { ...attempt, deliveryState: "somewhere-else" } : attempt,
    );
    const raw = documentFor({ ...result, attempts });

    expect(() => parseResult(raw)).toThrow(/must be one of/);
  });

  it("rejects a document with too many events", () => {
    const result = runResult();
    const raw = documentFor({ ...result, events: Array.from({ length: 2_001 }, () => ({})) });

    expect(() => parseResult(raw)).toThrow(/more than the supported/);
  });

  it("round-trips a fractional seeded random draw", () => {
    const result = runResult();
    const events = result.events.map((event) =>
      event.type === "attempt-completed" ? { ...event, randomDraw: 0.25 } : event,
    );
    const raw = documentFor({ ...result, events });
    const parsed = parseResult(raw);

    const completed = parsed.events.find((event) => event.type === "attempt-completed");
    expect(completed && "randomDraw" in completed ? completed.randomDraw : null).toBe(0.25);
  });

  it("rejects a random draw outside the half-open interval", () => {
    const result = runResult();
    const events = result.events.map((event) =>
      event.type === "attempt-completed" ? { ...event, randomDraw: 1 } : event,
    );

    expect(() => parseResult(documentFor({ ...result, events }))).toThrow(/0 \(inclusive\)/);
  });

  it("reports the problems as a typed error", () => {
    const raw = documentFor({ ...runResult(), status: "simulated-teleported" });

    expect(() => parseResult(raw)).toThrow(SimulationDocumentError);
  });
});
