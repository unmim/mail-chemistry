// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import type { ProviderBehaviorProfile, ProviderConfig } from "@/lib/simulation/types";
import type { SimulatedProviderDefinition } from "@/lib/providers/types";

export const SIMULATED_PROVIDERS = [
  {
    id: "northstar",
    name: "Northstar Mail",
    description: "The first simulated provider in the default route.",
    capabilities: ["send", "delivery-status", "idempotency"],
  },
  {
    id: "beacon",
    name: "Beacon Send",
    description: "A simulated secondary provider used for fallback.",
    capabilities: ["send", "idempotency"],
  },
  {
    id: "cobalt",
    name: "Cobalt Relay",
    description: "A simulated final fallback provider.",
    capabilities: ["send"],
  },
] as const satisfies readonly SimulatedProviderDefinition[];

/**
 * The simulated behavior of each fictional provider.
 *
 * These profiles are the only source of the provider models: they describe how reachable a
 * provider is, how often a reachable attempt confirms the delivery, which failures it produces,
 * how long it takes to answer, and how much traffic it accepts.
 */
export const SIMULATED_PROVIDER_BEHAVIORS = {
  northstar: {
    availability: 0.97,
    reliability: 0.85,
    errorMix: [
      { category: "network", weight: 2 },
      { category: "provider-error", weight: 2 },
      { category: "rate-limit", weight: 1 },
      { category: "timeout", weight: 1 },
      { category: "unknown", weight: 1 },
      { category: "accepted-unconfirmed", weight: 1 },
      { category: "delivery-failure", weight: 1 },
    ],
    latency: { minMs: 40, maxMs: 220 },
    rateLimit: { limit: 50, windowMs: 60_000 },
    quota: { limit: 100 },
  },
  beacon: {
    availability: 0.98,
    reliability: 0.9,
    errorMix: [
      { category: "network", weight: 2 },
      { category: "rate-limit", weight: 2 },
      { category: "provider-error", weight: 1 },
      { category: "timeout", weight: 1 },
      { category: "unknown", weight: 1 },
    ],
    latency: { minMs: 30, maxMs: 140 },
    rateLimit: { limit: 50, windowMs: 60_000 },
    quota: { limit: 100 },
  },
  cobalt: {
    availability: 0.9,
    reliability: 0.88,
    errorMix: [
      { category: "network", weight: 2 },
      { category: "provider-error", weight: 2 },
      { category: "timeout", weight: 2 },
      { category: "unknown", weight: 1 },
      { category: "delivery-failure", weight: 1 },
      { category: "accepted-unconfirmed", weight: 1 },
    ],
    latency: { minMs: 80, maxMs: 600 },
    rateLimit: { limit: 50, windowMs: 60_000 },
    quota: { limit: 100 },
  },
} as const satisfies Record<string, ProviderBehaviorProfile>;

export function createDefaultProviderConfigs(): ProviderConfig[] {
  return SIMULATED_PROVIDERS.map((provider, index) => ({
    id: provider.id,
    name: provider.name,
    description: provider.description,
    enabled: true,
    priority: index + 1,
    capabilities: provider.capabilities,
    behavior: SIMULATED_PROVIDER_BEHAVIORS[provider.id],
  }));
}

/**
 * The catalog's own behavior profile of a provider.
 *
 * The playground uses it to tell an edited profile from the catalog's profile, and to put a
 * provider back the way the catalog describes it.
 */
export function getDefaultProviderBehavior(
  providerId: string,
): ProviderBehaviorProfile | undefined {
  const behavior =
    SIMULATED_PROVIDER_BEHAVIORS[providerId as keyof typeof SIMULATED_PROVIDER_BEHAVIORS];
  return behavior;
}
