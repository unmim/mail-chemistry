// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { beforeEach, describe, expect, it } from "vitest";
import {
  clearPreferences,
  PREFERENCES_STORAGE_KEY,
  parsePreferences,
  readPreferences,
  writePreferences,
} from "@/lib/storage/preferences";

const validPreferences = {
  version: 1 as const,
  scenarioId: "fallback-success",
  providers: [
    { id: "northstar", enabled: true, priority: 1 },
    { id: "beacon", enabled: false, priority: 2 },
    { id: "cobalt", enabled: true, priority: 3 },
  ],
};

describe("playground preferences", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("parses a valid non-sensitive preference record", () => {
    expect(parsePreferences(JSON.stringify(validPreferences))).toEqual(validPreferences);
  });

  it("keeps a valid simulation seed", () => {
    const preferences = { ...validPreferences, seed: 42 };

    expect(parsePreferences(JSON.stringify(preferences))).toEqual(preferences);
  });

  it("drops an invalid simulation seed instead of the whole record", () => {
    const parsed = parsePreferences(JSON.stringify({ ...validPreferences, seed: -5 }));

    expect(parsed?.scenarioId).toBe("fallback-success");
    expect(parsed?.seed).toBeUndefined();
  });

  it("keeps valid retry preferences", () => {
    const preferences = {
      ...validPreferences,
      retryLimit: 2,
      retryBackoffMs: 500,
      retryJitterMs: 250,
      retryAmbiguousWithIdempotency: true,
    };

    expect(parsePreferences(JSON.stringify(preferences))).toEqual(preferences);
  });

  it("drops an invalid retry limit instead of the whole record", () => {
    const parsed = parsePreferences(JSON.stringify({ ...validPreferences, retryLimit: 99 }));

    expect(parsed?.scenarioId).toBe("fallback-success");
    expect(parsed?.retryLimit).toBeUndefined();
  });

  it("drops an invalid retry backoff instead of the whole record", () => {
    const parsed = parsePreferences(JSON.stringify({ ...validPreferences, retryBackoffMs: -1 }));

    expect(parsed?.scenarioId).toBe("fallback-success");
    expect(parsed?.retryBackoffMs).toBeUndefined();
  });

  it("drops an invalid retry jitter instead of the whole record", () => {
    const parsed = parsePreferences(JSON.stringify({ ...validPreferences, retryJitterMs: 1.5 }));

    expect(parsed?.scenarioId).toBe("fallback-success");
    expect(parsed?.retryJitterMs).toBeUndefined();
  });

  it("drops a non-boolean idempotency setting instead of the whole record", () => {
    const parsed = parsePreferences(
      JSON.stringify({ ...validPreferences, retryAmbiguousWithIdempotency: "yes" }),
    );

    expect(parsed?.scenarioId).toBe("fallback-success");
    expect(parsed?.retryAmbiguousWithIdempotency).toBeUndefined();
  });

  it("keeps valid circuit-breaker preferences", () => {
    const preferences = {
      ...validPreferences,
      circuitBreakerEnabled: true,
      circuitFailureThreshold: 2,
      circuitRecoveryTimeoutMs: 1_000,
      circuitSuccessThreshold: 2,
    };

    expect(parsePreferences(JSON.stringify(preferences))).toEqual(preferences);
  });

  it("drops an invalid circuit failure threshold instead of the whole record", () => {
    const parsed = parsePreferences(
      JSON.stringify({ ...validPreferences, circuitFailureThreshold: 99 }),
    );

    expect(parsed?.scenarioId).toBe("fallback-success");
    expect(parsed?.circuitFailureThreshold).toBeUndefined();
  });

  it("drops an invalid circuit recovery timeout instead of the whole record", () => {
    const parsed = parsePreferences(
      JSON.stringify({ ...validPreferences, circuitRecoveryTimeoutMs: -1 }),
    );

    expect(parsed?.scenarioId).toBe("fallback-success");
    expect(parsed?.circuitRecoveryTimeoutMs).toBeUndefined();
  });

  it("drops an invalid circuit success threshold instead of the whole record", () => {
    const parsed = parsePreferences(
      JSON.stringify({ ...validPreferences, circuitSuccessThreshold: 0 }),
    );

    expect(parsed?.scenarioId).toBe("fallback-success");
    expect(parsed?.circuitSuccessThreshold).toBeUndefined();
  });

  it("drops a non-boolean circuit-breaker setting instead of the whole record", () => {
    const parsed = parsePreferences(
      JSON.stringify({ ...validPreferences, circuitBreakerEnabled: "on" }),
    );

    expect(parsed?.scenarioId).toBe("fallback-success");
    expect(parsed?.circuitBreakerEnabled).toBeUndefined();
  });

  it("keeps the advanced-mode setting", () => {
    const preferences = { ...validPreferences, advancedMode: true };

    expect(parsePreferences(JSON.stringify(preferences))).toEqual(preferences);
  });

  it("drops a non-boolean advanced-mode setting instead of the whole record", () => {
    const parsed = parsePreferences(JSON.stringify({ ...validPreferences, advancedMode: "yes" }));

    expect(parsed?.scenarioId).toBe("fallback-success");
    expect(parsed?.advancedMode).toBeUndefined();
  });

  it("rejects malformed JSON", () => {
    expect(parsePreferences("not-json")).toBeNull();
  });

  it("keeps a valid stored behavior profile", () => {
    const behavior = {
      availability: 0.5,
      reliability: 0.6,
      errorMix: [{ category: "network", weight: 2 }],
      latency: { minMs: 10, maxMs: 100 },
      rateLimit: { limit: 5, windowMs: 1_000 },
      quota: { limit: 20 },
    };
    const preferences = {
      ...validPreferences,
      providers: validPreferences.providers.map((provider, index) =>
        index === 0 ? { ...provider, behavior } : provider,
      ),
    };

    const parsed = parsePreferences(JSON.stringify(preferences));

    expect(parsed?.providers[0]?.behavior).toEqual(behavior);
  });

  it("drops an invalid stored behavior profile instead of the whole record", () => {
    const preferences = {
      ...validPreferences,
      providers: validPreferences.providers.map((provider, index) =>
        index === 0
          ? {
              ...provider,
              behavior: { availability: 2, reliability: 0.5, errorMix: [], latency: {} },
            }
          : provider,
      ),
    };

    const parsed = parsePreferences(JSON.stringify(preferences));

    expect(parsed?.scenarioId).toBe("fallback-success");
    expect(parsed?.providers[0]?.behavior).toBeUndefined();
  });

  it("drops a stored behavior profile with a failure category the mix cannot contain", () => {
    const preferences = {
      ...validPreferences,
      providers: validPreferences.providers.map((provider, index) =>
        index === 0
          ? {
              ...provider,
              behavior: {
                availability: 0.5,
                reliability: 0.5,
                errorMix: [{ category: "none", weight: 1 }],
                latency: { minMs: 10, maxMs: 100 },
              },
            }
          : provider,
      ),
    };

    const parsed = parsePreferences(JSON.stringify(preferences));

    expect(parsed?.providers[0]?.behavior).toBeUndefined();
  });

  it("drops a stored behavior profile whose latency range is inverted", () => {
    const preferences = {
      ...validPreferences,
      providers: validPreferences.providers.map((provider, index) =>
        index === 0
          ? {
              ...provider,
              behavior: {
                availability: 0.5,
                reliability: 0.5,
                errorMix: [{ category: "network", weight: 1 }],
                latency: { minMs: 300, maxMs: 100 },
              },
            }
          : provider,
      ),
    };

    const parsed = parsePreferences(JSON.stringify(preferences));

    expect(parsed?.providers[0]?.behavior).toBeUndefined();
  });

  it("rejects unknown providers", () => {
    const preferences = {
      ...validPreferences,
      providers: validPreferences.providers.map((provider, index) =>
        index === 0 ? { ...provider, id: "unknown" } : provider,
      ),
    };

    expect(parsePreferences(JSON.stringify(preferences))).toBeNull();
  });

  it("rejects duplicate priorities", () => {
    const preferences = {
      ...validPreferences,
      providers: validPreferences.providers.map((provider, index) =>
        index === 1 ? { ...provider, priority: 1 } : provider,
      ),
    };

    expect(parsePreferences(JSON.stringify(preferences))).toBeNull();
  });

  it("rejects an unknown scenario", () => {
    expect(
      parsePreferences(JSON.stringify({ ...validPreferences, scenarioId: "unknown" })),
    ).toBeNull();
  });

  it("rejects oversized storage values", () => {
    expect(parsePreferences("x".repeat(16_385))).toBeNull();
  });

  it("writes, reads, and clears only its own storage key", () => {
    window.localStorage.setItem("unrelated", "keep");

    expect(writePreferences(window.localStorage, validPreferences)).toBe(true);
    expect(readPreferences(window.localStorage)).toEqual(validPreferences);
    expect(clearPreferences(window.localStorage)).toBe(true);
    expect(window.localStorage.getItem(PREFERENCES_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem("unrelated")).toBe("keep");
  });
});
