// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { challengePolicyValues } from "@/features/playground/challenge-policies";
import { INCIDENT_CHALLENGES } from "@/lib/simulation/challenges";

const primaryOutage = INCIDENT_CHALLENGES[0];
const primaryThrottle = INCIDENT_CHALLENGES[1];

describe("challengePolicyValues", () => {
  it("reads the retry policy a challenge pins", () => {
    const values = challengePolicyValues(primaryThrottle);

    expect(values.retryLimit).toBe(0);
    expect(values.backoffMs).toBe(0);
    expect(values.jitterMs).toBe(0);
    expect(values.retryAmbiguous).toBe(false);
  });

  it("reads the circuit-breaker policy a challenge pins", () => {
    const values = challengePolicyValues(primaryThrottle);

    expect(values.circuitEnabled).toBe(true);
    expect(values.failureThreshold).toBe(2);
    expect(values.recoveryTimeoutMs).toBe(3_600_000);
    expect(values.successThreshold).toBe(1);
  });

  it("contributes nothing for a policy the challenge does not pin", () => {
    const values = challengePolicyValues(primaryOutage);

    expect(values).toEqual({});
  });

  it("never invents a value the challenge did not pin", () => {
    const values = challengePolicyValues({
      ...primaryThrottle,
      retryPolicy: undefined,
    });

    expect(values.retryLimit).toBeUndefined();
    expect(values.backoffMs).toBeUndefined();
    expect(values.jitterMs).toBeUndefined();
    expect(values.retryAmbiguous).toBeUndefined();
    expect(values.circuitEnabled).toBe(true);
  });
});
