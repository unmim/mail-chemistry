// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  parsePercent,
  parseProfileValues,
  profileControlValues,
  summarizeProfile,
  type ProfileControlValues,
} from "@/features/playground/profile-values";
import { SIMULATED_PROVIDER_BEHAVIORS } from "@/lib/providers/catalog";

const baseValues: ProfileControlValues = {
  availabilityText: "97",
  reliabilityText: "85",
  latencyMinText: "40",
  latencyMaxText: "220",
  rateLimitEnabled: true,
  rateLimitLimitText: "50",
  rateLimitWindowText: "60000",
  quotaEnabled: true,
  quotaLimitText: "100",
  failures: [{ category: "network", weightText: "2" }],
};

describe("parsePercent", () => {
  it("reads a percentage into a probability", () => {
    expect(parsePercent("97")).toBeCloseTo(0.97);
  });

  it("reads a percentage with a fraction", () => {
    expect(parsePercent("97.5")).toBeCloseTo(0.975);
  });

  it("reads zero", () => {
    expect(parsePercent("0")).toBe(0);
  });

  it("rejects a percentage above one hundred", () => {
    expect(parsePercent("101")).toBeNull();
  });

  it("rejects a negative percentage", () => {
    expect(parsePercent("-1")).toBeNull();
  });

  it("rejects text that is not a number", () => {
    expect(parsePercent("often")).toBeNull();
  });
});

describe("parseProfileValues", () => {
  it("reads a profile the engine can use", () => {
    const parsed = parseProfileValues(baseValues);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.profile.availability).toBeCloseTo(0.97);
    expect(parsed.profile.reliability).toBeCloseTo(0.85);
    expect(parsed.profile.latency).toEqual({ minMs: 40, maxMs: 220 });
    expect(parsed.profile.rateLimit).toEqual({ limit: 50, windowMs: 60_000 });
    expect(parsed.profile.quota).toEqual({ limit: 100 });
    expect(parsed.profile.errorMix).toEqual([{ category: "network", weight: 2 }]);
  });

  it("drops the rate limit when it is switched off", () => {
    const parsed = parseProfileValues({ ...baseValues, rateLimitEnabled: false });

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.profile.rateLimit).toBeUndefined();
  });

  it("drops the quota when it is switched off", () => {
    const parsed = parseProfileValues({ ...baseValues, quotaEnabled: false });

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.profile.quota).toBeUndefined();
  });

  it("refuses an availability above one hundred percent", () => {
    const parsed = parseProfileValues({ ...baseValues, availabilityText: "120" });

    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.message).toContain("availability");
  });

  it("refuses a latency that is not a whole number", () => {
    const parsed = parseProfileValues({ ...baseValues, latencyMinText: "12.5" });

    expect(parsed.ok).toBe(false);
  });

  it("refuses a minimum latency above the maximum latency", () => {
    const parsed = parseProfileValues({ ...baseValues, latencyMinText: "300" });

    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.message).toContain("minimum latency");
  });

  it("refuses a rate-limit window of zero", () => {
    const parsed = parseProfileValues({ ...baseValues, rateLimitWindowText: "0" });

    expect(parsed.ok).toBe(false);
  });

  it("refuses a failure mix without a failure", () => {
    const parsed = parseProfileValues({ ...baseValues, failures: [] });

    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.message).toContain("at least one failure");
  });

  it("refuses a failure with a weight of zero", () => {
    const parsed = parseProfileValues({
      ...baseValues,
      failures: [{ category: "network", weightText: "0" }],
    });

    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.message).toContain("positive weight");
  });

  it("refuses a failure category the mix cannot contain", () => {
    const parsed = parseProfileValues({
      ...baseValues,
      failures: [{ category: "none", weightText: "1" }],
    });

    expect(parsed.ok).toBe(false);
  });
});

describe("profileControlValues", () => {
  it("shows a catalog profile as the controls show it", () => {
    const values = profileControlValues(SIMULATED_PROVIDER_BEHAVIORS.northstar);

    expect(values.availabilityText).toBe("97");
    expect(values.reliabilityText).toBe("85");
    expect(values.latencyMinText).toBe("40");
    expect(values.latencyMaxText).toBe("220");
    expect(values.failures).toHaveLength(7);
  });

  it("reads a profile back into the same profile", () => {
    const values = profileControlValues(SIMULATED_PROVIDER_BEHAVIORS.beacon);
    const parsed = parseProfileValues(values);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.profile).toEqual(SIMULATED_PROVIDER_BEHAVIORS.beacon);
  });
});

describe("summarizeProfile", () => {
  it("describes a usable profile", () => {
    expect(summarizeProfile(baseValues)).toBe(
      "97% reachable, 85% delivery confirmation, 40 to 220 ms",
    );
  });

  it("says that an unusable profile cannot be used yet", () => {
    expect(summarizeProfile({ ...baseValues, availabilityText: "" })).toBe("Not usable yet");
  });
});
