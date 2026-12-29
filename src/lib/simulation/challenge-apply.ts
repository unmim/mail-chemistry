// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The route a challenge starts with.
 *
 * Applying a challenge replaces the playground's route with the route the challenge names, so the
 * run a learner produces is exactly the run the challenge describes. The application is data: it
 * changes the route, never an executable rule of the engine.
 */

import { getDefaultProviderBehavior } from "@/lib/providers/catalog";
import { cloneBehaviorProfile } from "@/lib/simulation/behavior-profile";
import type { Challenge } from "@/lib/simulation/challenge";
import type { ProviderConfig } from "@/lib/simulation/types";

/**
 * Applies a challenge's route to a provider configuration.
 *
 * The challenge's route is the complete route: a provider the challenge does not name is switched
 * off, so a challenge never silently gains a provider its author did not put there. Every provider
 * gets the behavior profile the challenge names, or the catalog's own profile when the challenge
 * names none, so an edited profile from an earlier experiment cannot change the challenge's run.
 */
export function applyChallengeToProviders(
  challenge: Challenge,
  providers: readonly ProviderConfig[],
): ProviderConfig[] {
  const routeById = new Map(challenge.route.map((entry) => [entry.providerId, entry]));

  return providers.map((provider) => {
    const entry = routeById.get(provider.id);
    const behavior = entry?.behavior ?? getDefaultProviderBehavior(provider.id);

    return {
      ...provider,
      enabled: entry?.enabled ?? false,
      priority: entry?.priority ?? provider.priority,
      ...(behavior ? { behavior: cloneBehaviorProfile(behavior) } : { behavior: undefined }),
    };
  });
}
