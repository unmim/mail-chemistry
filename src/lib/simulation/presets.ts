// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The beginner presets of the Free Lab.
 *
 * A preset is a named starting point: a scenario, a route, a seed, and the one idea the run is
 * meant to teach. It is not a different simulation — a preset runs through exactly the same engine
 * and the same safety rule as a hand-built configuration — it only removes the work of assembling
 * one by hand.
 */

import { getDefaultProviderBehavior } from "@/lib/providers/catalog";
import { cloneBehaviorProfile } from "@/lib/simulation/behavior-profile";
import { isSimulationScenarioId } from "@/lib/simulation/scenarios";
import type { ProviderConfig } from "@/lib/simulation/types";

/** One provider's place in a preset's route. */
export interface BeginnerPresetRouteEntry {
  providerId: string;
  enabled: boolean;
  priority: number;
}

/** A named starting point for someone who has never opened the playground. */
export interface BeginnerPreset {
  id: string;
  name: string;
  /** The one idea this run teaches, in one sentence. */
  lesson: string;
  /** What to look for in the route map and in the message flow. */
  lookFor: string;
  scenarioId: string;
  seed: number;
  route: readonly BeginnerPresetRouteEntry[];
}

export const BEGINNER_PRESETS = [
  {
    id: "happy-path",
    name: "A message that goes out",
    lesson:
      "The first provider accepts the message and confirms the simulated delivery, so the route stops there and never touches a fallback.",
    lookFor:
      "The route map shows one confirmed provider, and the message flow ends with a confirmed simulated delivery.",
    scenarioId: "primary-success",
    seed: 1,
    route: [
      { providerId: "northstar", enabled: true, priority: 1 },
      { providerId: "beacon", enabled: true, priority: 2 },
      { providerId: "cobalt", enabled: true, priority: 3 },
    ],
  },
  {
    id: "safe-fallback",
    name: "The first provider is down",
    lesson:
      "A provider that rejects before accepting the message never took responsibility for it, so moving on to the next provider is safe.",
    lookFor:
      "The first provider fails, the second one confirms the simulated delivery, and the flow says the fallback was safe.",
    scenarioId: "fallback-success",
    seed: 1,
    route: [
      { providerId: "northstar", enabled: true, priority: 1 },
      { providerId: "beacon", enabled: true, priority: 2 },
      { providerId: "cobalt", enabled: true, priority: 3 },
    ],
  },
  {
    id: "unknown-outcome",
    name: "Nobody knows what happened",
    lesson:
      "When acceptance cannot be established, trying another provider could deliver the message twice, so the route stops instead.",
    lookFor:
      "The message flow ends with an ambiguous outcome and explains the duplicate-delivery risk.",
    scenarioId: "primary-ambiguous",
    seed: 1,
    route: [
      { providerId: "northstar", enabled: true, priority: 1 },
      { providerId: "beacon", enabled: true, priority: 2 },
      { providerId: "cobalt", enabled: true, priority: 3 },
    ],
  },
  {
    id: "same-seed-same-run",
    name: "The same seed, the same run",
    lesson:
      "A seed decides the simulated outcome, so the same route and the same seed always reproduce the same run.",
    lookFor:
      "In the advanced controls, seed 1 confirms the delivery and seed 7 leaves the outcome unknown on the very same route.",
    scenarioId: "provider-behavior",
    seed: 1,
    route: [
      { providerId: "northstar", enabled: true, priority: 1 },
      { providerId: "beacon", enabled: true, priority: 2 },
      { providerId: "cobalt", enabled: true, priority: 3 },
    ],
  },
] as const satisfies readonly BeginnerPreset[];

export const DEFAULT_BEGINNER_PRESET_ID = BEGINNER_PRESETS[0].id;

export function getBeginnerPreset(id: string): BeginnerPreset | undefined {
  return BEGINNER_PRESETS.find((preset) => preset.id === id);
}

/**
 * Applies a preset's route to a provider configuration.
 *
 * The function changes what the preset names and puts every provider's behavior profile back the
 * way the catalog describes it, so the run a starting point produces is exactly the run the
 * starting point describes. A provider the preset does not mention keeps its own enablement and
 * priority.
 */
export function applyBeginnerPreset(
  preset: BeginnerPreset,
  providers: readonly ProviderConfig[],
): ProviderConfig[] {
  const routeById = new Map(preset.route.map((entry) => [entry.providerId, entry]));

  return providers.map((provider) => {
    const entry = routeById.get(provider.id);
    const defaultBehavior = getDefaultProviderBehavior(provider.id);
    return {
      ...provider,
      ...(entry ? { enabled: entry.enabled, priority: entry.priority } : {}),
      ...(defaultBehavior ? { behavior: cloneBehaviorProfile(defaultBehavior) } : {}),
    };
  });
}

/** Whether every preset names a real scenario and a complete, ordered route. */
export function isBeginnerPresetSetValid(): boolean {
  return BEGINNER_PRESETS.every(
    (preset) =>
      isSimulationScenarioId(preset.scenarioId) &&
      preset.route.length > 0 &&
      new Set(preset.route.map((entry) => entry.providerId)).size === preset.route.length &&
      new Set(preset.route.map((entry) => entry.priority)).size === preset.route.length,
  );
}
