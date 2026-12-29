// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  cloneBehaviorProfile,
  ERROR_MIX_CATEGORIES,
  MAX_LATENCY_MS,
  sameBehaviorProfile,
  validateBehaviorProfile,
} from "@/lib/simulation/behavior-profile";
import { SIMULATED_PROVIDER_BEHAVIORS } from "@/lib/providers/catalog";
import type { ProviderBehaviorProfile } from "@/lib/simulation/types";

const validProfile: ProviderBehaviorProfile = {
  availability: 0.97,
  reliability: 0.85,
  errorMix: [{ category: "network", weight: 2 }],
  latency: { minMs: 40, maxMs: 220 },
  rateLimit: { limit: 50, windowMs: 60_000 },
  quota: { limit: 100 },
};

describe("validateBehaviorProfile", () => {
  it("accepts a profile the engine can use", () => {
    expect(validateBehaviorProfile(validProfile)).toEqual([]);
  });

  it("accepts every catalog profile", () => {
    for (const profile of Object.values(SIMULATED_PROVIDER_BEHAVIORS)) {
      expect(validateBehaviorProfile(profile)).toEqual([]);
    }
  });

  it("rejects an availability above one", () => {
    const issues = validateBehaviorProfile({ ...validProfile, availability: 1.5 });

    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("availability");
  });

  it("rejects a reliability below zero", () => {
    const issues = validateBehaviorProfile({ ...validProfile, reliability: -0.1 });

    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("reliability");
  });

  it("rejects a minimum latency above the maximum latency", () => {
    const issues = validateBehaviorProfile({
      ...validProfile,
      latency: { minMs: 300, maxMs: 200 },
    });

    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("minimum latency");
  });

  it("rejects a latency above the longest simulated response time", () => {
    const issues = validateBehaviorProfile({
      ...validProfile,
      latency: { minMs: 0, maxMs: MAX_LATENCY_MS + 1 },
    });

    expect(issues).toHaveLength(1);
  });

  it("rejects an empty failure mix", () => {
    const issues = validateBehaviorProfile({ ...validProfile, errorMix: [] });

    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("at least one failure category");
  });

  it("rejects a failure category the mix cannot contain", () => {
    const issues = validateBehaviorProfile({
      ...validProfile,
      errorMix: [{ category: "none", weight: 1 }],
    });

    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("failure mix cannot contain");
  });

  it("rejects a failure with a weight of zero", () => {
    const issues = validateBehaviorProfile({
      ...validProfile,
      errorMix: [{ category: "network", weight: 0 }],
    });

    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("positive weight");
  });

  it("rejects a rate-limit window of zero", () => {
    const issues = validateBehaviorProfile({
      ...validProfile,
      rateLimit: { limit: 50, windowMs: 0 },
    });

    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("rate limit window");
  });

  it("rejects a negative quota", () => {
    const issues = validateBehaviorProfile({ ...validProfile, quota: { limit: -1 } });

    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("quota");
  });

  it("names the provider in every issue", () => {
    const issues = validateBehaviorProfile(
      { ...validProfile, availability: 2 },
      'Provider "northstar" behavior profile',
    );

    expect(issues[0]).toContain('Provider "northstar"');
  });
});

describe("sameBehaviorProfile", () => {
  it("finds two equal profiles equal", () => {
    expect(sameBehaviorProfile(validProfile, { ...validProfile })).toBe(true);
  });

  it("finds a changed reachability different", () => {
    expect(sameBehaviorProfile(validProfile, { ...validProfile, availability: 0.5 })).toBe(false);
  });

  it("finds a changed failure weight different", () => {
    const changed = {
      ...validProfile,
      errorMix: [{ category: "network" as const, weight: 3 }],
    };

    expect(sameBehaviorProfile(validProfile, changed)).toBe(false);
  });

  it("finds a removed quota different", () => {
    const { quota: _removed, ...withoutQuota } = validProfile;

    expect(sameBehaviorProfile(validProfile, withoutQuota)).toBe(false);
  });

  it("finds two missing profiles equal", () => {
    expect(sameBehaviorProfile(undefined, undefined)).toBe(true);
  });
});

describe("cloneBehaviorProfile", () => {
  it("copies the failure mix instead of sharing it", () => {
    const copy = cloneBehaviorProfile(validProfile);

    expect(copy).toEqual(validProfile);
    expect(copy.errorMix).not.toBe(validProfile.errorMix);
    expect(copy.errorMix[0]).not.toBe(validProfile.errorMix[0]);
  });

  it("leaves the catalog profile unchanged", () => {
    const copy = cloneBehaviorProfile(SIMULATED_PROVIDER_BEHAVIORS.northstar);
    const first = copy.errorMix[0];
    if (!first) {
      throw new Error("The catalog profile must describe at least one failure.");
    }
    first.weight = 99;

    expect(SIMULATED_PROVIDER_BEHAVIORS.northstar.errorMix[0]?.weight).toBe(2);
  });
});

describe("ERROR_MIX_CATEGORIES", () => {
  it("keeps a confirmed delivery out of the failure mix", () => {
    expect(ERROR_MIX_CATEGORIES).not.toContain("none");
  });

  it("keeps an unreachable provider out of the failure mix", () => {
    expect(ERROR_MIX_CATEGORIES).not.toContain("unavailable");
  });
});
