// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  validateCircuitBreakerPolicyValues,
  validateRetryPolicyValues,
} from "@/lib/simulation/policy-validation";

describe("validateRetryPolicyValues", () => {
  it("accepts a policy without one", () => {
    expect(validateRetryPolicyValues(undefined)).toEqual([]);
  });

  it("accepts an empty policy", () => {
    expect(validateRetryPolicyValues({})).toEqual([]);
  });

  it("accepts a policy inside the engine's limits", () => {
    expect(
      validateRetryPolicyValues({
        maxRetries: 3,
        backoffMs: 500,
        jitterMs: 100,
        retryAmbiguousWithIdempotency: true,
      }),
    ).toEqual([]);
  });

  it("accepts the engine's boundary limits", () => {
    expect(validateRetryPolicyValues({ maxRetries: 0, backoffMs: 0, jitterMs: 0 })).toEqual([]);
    expect(
      validateRetryPolicyValues({
        maxRetries: 5,
        backoffMs: 300_000,
        jitterMs: 300_000,
        retryAmbiguousWithIdempotency: false,
      }),
    ).toEqual([]);
  });

  it("reports a retry limit above the engine's limit", () => {
    expect(validateRetryPolicyValues({ maxRetries: 6 })).toContain(
      "The retry limit must be an integer from 0 to 5.",
    );
  });

  it("reports a negative retry limit", () => {
    expect(validateRetryPolicyValues({ maxRetries: -1 })).toContain(
      "The retry limit must be an integer from 0 to 5.",
    );
  });

  it("reports a retry limit that is not a whole number", () => {
    expect(validateRetryPolicyValues({ maxRetries: 1.5 })).toContain(
      "The retry limit must be an integer from 0 to 5.",
    );
  });

  it("reports a backoff above the engine's limit", () => {
    expect(validateRetryPolicyValues({ backoffMs: 300_001 })).toContain(
      "The retry backoff must be a whole number of milliseconds up to 300000.",
    );
  });

  it("reports a negative or fractional backoff", () => {
    expect(validateRetryPolicyValues({ backoffMs: -1 })).toContain(
      "The retry backoff must be a whole number of milliseconds up to 300000.",
    );
    expect(validateRetryPolicyValues({ backoffMs: 1.5 })).toContain(
      "The retry backoff must be a whole number of milliseconds up to 300000.",
    );
  });

  it("reports a jitter that is not a whole number", () => {
    expect(validateRetryPolicyValues({ jitterMs: 1.5 })).toContain(
      "The retry jitter must be a whole number of milliseconds up to 300000.",
    );
    expect(validateRetryPolicyValues({ jitterMs: -1 })).toContain(
      "The retry jitter must be a whole number of milliseconds up to 300000.",
    );
  });

  it("reports a setting that is not true or false", () => {
    expect(
      validateRetryPolicyValues({ retryAmbiguousWithIdempotency: "yes" as unknown as boolean }),
    ).toContain("The idempotency-protected retry setting must be true or false.");
  });
});

describe("validateCircuitBreakerPolicyValues", () => {
  it("accepts a policy without one", () => {
    expect(validateCircuitBreakerPolicyValues(undefined)).toEqual([]);
  });

  it("accepts an empty policy", () => {
    expect(validateCircuitBreakerPolicyValues({})).toEqual([]);
  });

  it("accepts a policy inside the engine's limits", () => {
    expect(
      validateCircuitBreakerPolicyValues({
        failureThreshold: 3,
        recoveryTimeoutMs: 30_000,
        successThreshold: 2,
      }),
    ).toEqual([]);
  });

  it("accepts the engine's boundary limits", () => {
    expect(
      validateCircuitBreakerPolicyValues({
        failureThreshold: 1,
        successThreshold: 1,
        recoveryTimeoutMs: 0,
      }),
    ).toEqual([]);
    expect(
      validateCircuitBreakerPolicyValues({
        failureThreshold: 10,
        successThreshold: 5,
        recoveryTimeoutMs: 3_600_000,
      }),
    ).toEqual([]);
  });

  it("reports a failure threshold above the engine's limit", () => {
    expect(validateCircuitBreakerPolicyValues({ failureThreshold: 11 })).toContain(
      "The circuit failure threshold must be an integer from 1 to 10.",
    );
  });

  it("reports a failure threshold below 1 or not whole", () => {
    for (const failureThreshold of [0, 1.5]) {
      expect(validateCircuitBreakerPolicyValues({ failureThreshold })).toContain(
        "The circuit failure threshold must be an integer from 1 to 10.",
      );
    }
  });

  it("reports a success threshold above the engine's limit", () => {
    expect(validateCircuitBreakerPolicyValues({ successThreshold: 6 })).toContain(
      "The circuit success threshold must be an integer from 1 to 5.",
    );
  });

  it("reports a success threshold below 1 or not whole", () => {
    for (const successThreshold of [0, 1.5]) {
      expect(validateCircuitBreakerPolicyValues({ successThreshold })).toContain(
        "The circuit success threshold must be an integer from 1 to 5.",
      );
    }
  });

  it("reports a recovery timeout above the engine's limit", () => {
    expect(validateCircuitBreakerPolicyValues({ recoveryTimeoutMs: 3_600_001 })).toContain(
      "The circuit recovery timeout must be a whole number of milliseconds up to 3600000.",
    );
  });

  it("reports a negative or fractional recovery timeout", () => {
    for (const recoveryTimeoutMs of [-1, 1.5]) {
      expect(validateCircuitBreakerPolicyValues({ recoveryTimeoutMs })).toContain(
        "The circuit recovery timeout must be a whole number of milliseconds up to 3600000.",
      );
    }
  });
});
