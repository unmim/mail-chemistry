// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { createDefaultProviderConfigs, getDefaultProviderBehavior } from "@/lib/providers/catalog";
import { applyChallengeToProviders } from "@/lib/simulation/challenge-apply";
import { INCIDENT_CHALLENGES } from "@/lib/simulation/challenges";

const primaryOutage = INCIDENT_CHALLENGES[0];

describe("applyChallengeToProviders", () => {
  it("applies the challenge's route", () => {
    const providers = applyChallengeToProviders(primaryOutage, createDefaultProviderConfigs());

    expect(providers.find((provider) => provider.id === "northstar")?.priority).toBe(1);
    expect(providers.find((provider) => provider.id === "cobalt")?.priority).toBe(3);
  });

  it("switches off a provider the challenge does not name", () => {
    const challenge = {
      ...primaryOutage,
      route: primaryOutage.route.filter((entry) => entry.providerId !== "cobalt"),
    };

    const providers = applyChallengeToProviders(challenge, createDefaultProviderConfigs());

    expect(providers.find((provider) => provider.id === "cobalt")?.enabled).toBe(false);
  });

  it("applies the challenge's own behavior profile", () => {
    const providers = applyChallengeToProviders(primaryOutage, createDefaultProviderConfigs());
    const northstar = providers.find((provider) => provider.id === "northstar");

    expect(northstar?.behavior?.availability).toBe(0);
  });

  it("never changes the catalog's own behavior profile", () => {
    applyChallengeToProviders(primaryOutage, createDefaultProviderConfigs());

    expect(getDefaultProviderBehavior("northstar")?.availability).toBe(0.97);
  });

  it("puts a provider without a challenge profile back to the catalog's profile", () => {
    const challenge = {
      ...primaryOutage,
      route: primaryOutage.route.map((entry) => ({
        providerId: entry.providerId,
        enabled: entry.enabled,
        priority: entry.priority,
      })),
    };
    const edited = createDefaultProviderConfigs().map((provider) =>
      provider.id === "northstar"
        ? {
            ...provider,
            behavior: {
              availability: 0.5,
              reliability: 0.5,
              errorMix: [{ category: "network" as const, weight: 1 }],
              latency: { minMs: 10, maxMs: 20 },
            },
          }
        : provider,
    );

    const providers = applyChallengeToProviders(challenge, edited);
    const northstar = providers.find((provider) => provider.id === "northstar");

    expect(northstar?.behavior).toEqual(getDefaultProviderBehavior("northstar"));
  });

  it("never changes the providers it was given", () => {
    const original = createDefaultProviderConfigs();

    applyChallengeToProviders(primaryOutage, original);

    expect(original.find((provider) => provider.id === "northstar")?.behavior?.availability).toBe(
      0.97,
    );
  });
});
