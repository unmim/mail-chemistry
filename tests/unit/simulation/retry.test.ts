// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  canRetryAmbiguousOutcome,
  DEFAULT_RETRY_POLICY,
  hasRetryBudget,
  resolveRetryDelay,
  resolveRetryPolicy,
} from "@/lib/simulation/retry";
import { createSeededRandomSource } from "@/lib/simulation/random";

describe("resolveRetryPolicy", () => {
  it("fills in the defaults when no policy is supplied", () => {
    expect(resolveRetryPolicy(undefined)).toEqual(DEFAULT_RETRY_POLICY);
  });

  it("keeps the supplied values", () => {
    const policy = resolveRetryPolicy({
      maxRetries: 3,
      backoffMs: 250,
      jitterMs: 50,
      retryAmbiguousWithIdempotency: true,
    });

    expect(policy).toEqual({
      maxRetries: 3,
      backoffMs: 250,
      jitterMs: 50,
      retryAmbiguousWithIdempotency: true,
    });
  });

  it("defaults the idempotency-protected retry to off", () => {
    expect(resolveRetryPolicy({ maxRetries: 2 }).retryAmbiguousWithIdempotency).toBe(false);
  });
});

describe("hasRetryBudget", () => {
  it("allows no retry when the limit is zero", () => {
    expect(hasRetryBudget(resolveRetryPolicy({ maxRetries: 0 }), 0)).toBe(false);
  });

  it("allows a retry while the budget remains", () => {
    const policy = resolveRetryPolicy({ maxRetries: 2 });

    expect(hasRetryBudget(policy, 0)).toBe(true);
    expect(hasRetryBudget(policy, 1)).toBe(true);
    expect(hasRetryBudget(policy, 2)).toBe(false);
  });
});

describe("canRetryAmbiguousOutcome", () => {
  it("refuses an ambiguous retry by default", () => {
    const policy = resolveRetryPolicy({ maxRetries: 2 });

    expect(
      canRetryAmbiguousOutcome({ policy, providerSupportsIdempotency: true, retriesUsed: 0 }),
    ).toBe(false);
  });

  it("refuses an ambiguous retry when the provider has no idempotency capability", () => {
    const policy = resolveRetryPolicy({
      maxRetries: 2,
      retryAmbiguousWithIdempotency: true,
    });

    expect(
      canRetryAmbiguousOutcome({ policy, providerSupportsIdempotency: false, retriesUsed: 0 }),
    ).toBe(false);
  });

  it("refuses an ambiguous retry when the budget is spent", () => {
    const policy = resolveRetryPolicy({
      maxRetries: 1,
      retryAmbiguousWithIdempotency: true,
    });

    expect(
      canRetryAmbiguousOutcome({ policy, providerSupportsIdempotency: true, retriesUsed: 1 }),
    ).toBe(false);
  });

  it("allows an ambiguous retry when the provider supports idempotency and the policy opts in", () => {
    const policy = resolveRetryPolicy({
      maxRetries: 1,
      retryAmbiguousWithIdempotency: true,
    });

    expect(
      canRetryAmbiguousOutcome({ policy, providerSupportsIdempotency: true, retriesUsed: 0 }),
    ).toBe(true);
  });
});

describe("resolveRetryDelay", () => {
  it("returns the backoff when the policy has no jitter", () => {
    const policy = resolveRetryPolicy({ backoffMs: 500, jitterMs: 0 });
    const source = {
      seed: 1,
      next: (): number => {
        throw new Error("A policy without jitter must not consume a draw.");
      },
    };

    expect(resolveRetryDelay(policy, source)).toBe(500);
  });

  it("adds the drawn jitter to the backoff", () => {
    const policy = resolveRetryPolicy({ backoffMs: 100, jitterMs: 1 });
    const source = { seed: 1, next: () => 0.9 };

    expect(resolveRetryDelay(policy, source)).toBe(101);
  });

  it("keeps the delay inside the jitter bound", () => {
    const policy = resolveRetryPolicy({ backoffMs: 100, jitterMs: 50 });

    for (let seed = 0; seed < 25; seed += 1) {
      const delay = resolveRetryDelay(policy, createSeededRandomSource(seed));
      expect(delay).toBeGreaterThanOrEqual(100);
      expect(delay).toBeLessThanOrEqual(150);
    }
  });

  it("produces the same delay for the same seed", () => {
    const policy = resolveRetryPolicy({ backoffMs: 100, jitterMs: 50 });

    expect(resolveRetryDelay(policy, createSeededRandomSource(7))).toBe(
      resolveRetryDelay(policy, createSeededRandomSource(7)),
    );
  });
});
