// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

"use client";

/**
 * The changes a user can make to the route itself.
 *
 * The hook owns the order of the providers, their enablement, and their behavior profiles. Every
 * change reports back to the playground, because a changed route means the previous result no
 * longer describes the configuration on screen.
 */

import { useCallback, type Dispatch, type SetStateAction } from "react";
import type { ProviderBehaviorProfile, ProviderConfig } from "@/lib/simulation/types";

export interface ProviderRouteActions {
  /** Enables or disables a provider. */
  toggleProvider: (providerId: string) => void;
  /** Moves a provider one place earlier or later in the route. */
  moveProvider: (providerId: string, direction: "earlier" | "later") => void;
  /** Applies a behavior profile to a provider. */
  applyProfile: (providerId: string, profile: ProviderBehaviorProfile) => void;
}

export function useProviderRoute(
  setProviders: Dispatch<SetStateAction<ProviderConfig[]>>,
  onRouteChanged: () => void,
): ProviderRouteActions {
  const toggleProvider = useCallback(
    (providerId: string) => {
      setProviders((current) =>
        current.map((provider) =>
          provider.id === providerId ? { ...provider, enabled: !provider.enabled } : provider,
        ),
      );
      onRouteChanged();
    },
    [onRouteChanged, setProviders],
  );

  const moveProvider = useCallback(
    (providerId: string, direction: "earlier" | "later") => {
      setProviders((current) => {
        const ordered = [...current].sort((left, right) => left.priority - right.priority);
        const currentIndex = ordered.findIndex((provider) => provider.id === providerId);
        const targetIndex = direction === "earlier" ? currentIndex - 1 : currentIndex + 1;
        if (currentIndex < 0 || targetIndex < 0 || targetIndex >= ordered.length) {
          return current;
        }

        const target = ordered[targetIndex];
        const source = ordered[currentIndex];
        if (!target || !source) {
          return current;
        }

        return current.map((provider) => {
          if (provider.id === source.id) {
            return { ...provider, priority: target.priority };
          }
          if (provider.id === target.id) {
            return { ...provider, priority: source.priority };
          }
          return provider;
        });
      });
      onRouteChanged();
    },
    [onRouteChanged, setProviders],
  );

  const applyProfile = useCallback(
    (providerId: string, profile: ProviderBehaviorProfile) => {
      setProviders((current) =>
        current.map((provider) =>
          provider.id === providerId ? { ...provider, behavior: profile } : provider,
        ),
      );
      onRouteChanged();
    },
    [onRouteChanged, setProviders],
  );

  return { toggleProvider, moveProvider, applyProfile };
}
