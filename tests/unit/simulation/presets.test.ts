// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { createDefaultProviderConfigs } from "@/lib/providers/catalog";
import {
  applyBeginnerPreset,
  BEGINNER_PRESETS,
  DEFAULT_BEGINNER_PRESET_ID,
  getBeginnerPreset,
  isBeginnerPresetSetValid,
} from "@/lib/simulation/presets";

describe("beginner presets", () => {
  it("names every preset with a unique id", () => {
    const ids = BEGINNER_PRESETS.map((preset) => preset.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("points the default preset at a real preset", () => {
    expect(getBeginnerPreset(DEFAULT_BEGINNER_PRESET_ID)).toBeDefined();
  });

  it("names a real scenario and a complete route for every preset", () => {
    expect(isBeginnerPresetSetValid()).toBe(true);
  });

  it("states the lesson and what to look for in plain language", () => {
    for (const preset of BEGINNER_PRESETS) {
      expect(preset.lesson.length).toBeGreaterThan(20);
      expect(preset.lookFor.length).toBeGreaterThan(20);
    }
  });

  it("returns no preset for an unknown id", () => {
    expect(getBeginnerPreset("nope")).toBeUndefined();
  });
});

describe("applyBeginnerPreset", () => {
  it("keeps the provider order of the preset", () => {
    const preset = BEGINNER_PRESETS[0];
    const applied = applyBeginnerPreset(preset, createDefaultProviderConfigs());

    expect(applied.map((provider) => provider.id)).toEqual(["northstar", "beacon", "cobalt"]);
    expect(applied.map((provider) => provider.priority)).toEqual([1, 2, 3]);
  });

  it("applies the enabled flag of the preset", () => {
    const preset = {
      ...BEGINNER_PRESETS[0],
      route: [
        { providerId: "northstar", enabled: false, priority: 1 },
        { providerId: "beacon", enabled: true, priority: 2 },
        { providerId: "cobalt", enabled: true, priority: 3 },
      ],
    };
    const applied = applyBeginnerPreset(preset, createDefaultProviderConfigs());

    expect(applied.find((provider) => provider.id === "northstar")?.enabled).toBe(false);
    expect(applied.find((provider) => provider.id === "beacon")?.enabled).toBe(true);
  });

  it("leaves a provider the preset does not mention untouched", () => {
    const preset = {
      ...BEGINNER_PRESETS[0],
      route: [{ providerId: "northstar", enabled: false, priority: 1 }],
    };
    const providers = createDefaultProviderConfigs().map((provider) =>
      provider.id === "beacon" ? { ...provider, enabled: false } : provider,
    );
    const applied = applyBeginnerPreset(preset, providers);

    expect(applied.find((provider) => provider.id === "beacon")?.enabled).toBe(false);
    expect(applied.find((provider) => provider.id === "cobalt")?.enabled).toBe(true);
  });

  it("does not change the identity of a provider", () => {
    const applied = applyBeginnerPreset(BEGINNER_PRESETS[0], createDefaultProviderConfigs());

    expect(applied.map((provider) => provider.name)).toEqual([
      "Northstar Mail",
      "Beacon Send",
      "Cobalt Relay",
    ]);
  });

  it("puts an edited profile back the way the catalog describes it", () => {
    const providers = createDefaultProviderConfigs().map((provider) =>
      provider.id === "northstar"
        ? {
            ...provider,
            behavior: provider.behavior
              ? { ...provider.behavior, availability: 0.1 }
              : provider.behavior,
          }
        : provider,
    );

    const applied = applyBeginnerPreset(BEGINNER_PRESETS[0], providers);

    expect(applied.find((provider) => provider.id === "northstar")?.behavior?.availability).toBe(
      0.97,
    );
  });
});
