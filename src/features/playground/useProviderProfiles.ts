// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

"use client";

/**
 * The editable behavior profiles of the route.
 *
 * The hook keeps the text the user typed, so a half-typed value never disappears, and it applies
 * a profile to the route only when the text describes a profile the engine can use. An invalid
 * value leaves the last usable profile in place and explains what is wrong.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { getDefaultProviderBehavior } from "@/lib/providers/catalog";
import { cloneBehaviorProfile, sameBehaviorProfile } from "@/lib/simulation/behavior-profile";
import type { ProviderBehaviorProfile, ProviderConfig } from "@/lib/simulation/types";
import {
  parseProfileValues,
  profileControlValues,
  type ProfileControlValues,
} from "@/features/playground/profile-values";

export interface ProviderProfileControls {
  /** The text every provider's profile shows. */
  drafts: Readonly<Record<string, ProfileControlValues>>;
  /** The problem with a provider's profile, when its text cannot be used. */
  issues: Readonly<Record<string, string>>;
  /** Applies a new text to a provider's profile. */
  change: (providerId: string, values: ProfileControlValues) => void;
  /** Puts a provider's profile back the way the catalog describes it. */
  reset: (providerId: string) => void;
}

export function useProviderProfiles(
  providers: readonly ProviderConfig[],
  onProfileChange: (providerId: string, profile: ProviderBehaviorProfile) => void,
): ProviderProfileControls {
  const [drafts, setDrafts] = useState<Record<string, ProfileControlValues>>({});
  const [issues, setIssues] = useState<Record<string, string>>({});
  const onChangeRef = useRef(onProfileChange);
  const observedRef = useRef<Record<string, ProviderBehaviorProfile | undefined>>({});

  useEffect(() => {
    onChangeRef.current = onProfileChange;
  }, [onProfileChange]);

  useEffect(() => {
    setDrafts((current) => {
      const next = { ...current };
      let changed = false;

      for (const provider of providers) {
        if (!provider.behavior) {
          continue;
        }
        // The draft follows the provider only when the profile changed outside this hook, for
        // example when a stored preference or a starting point replaced the route.
        if (!sameBehaviorProfile(observedRef.current[provider.id], provider.behavior)) {
          next[provider.id] = profileControlValues(provider.behavior);
          observedRef.current[provider.id] = provider.behavior;
          changed = true;
        }
      }

      return changed ? next : current;
    });
  }, [providers]);

  const change = useCallback((providerId: string, values: ProfileControlValues) => {
    setDrafts((current) => ({ ...current, [providerId]: values }));

    const parsed = parseProfileValues(values);
    if (!parsed.ok) {
      setIssues((current) => ({ ...current, [providerId]: parsed.message }));
      return;
    }

    setIssues((current) => {
      if (!(providerId in current)) {
        return current;
      }
      const { [providerId]: _removed, ...rest } = current;
      return rest;
    });
    observedRef.current[providerId] = parsed.profile;
    onChangeRef.current(providerId, parsed.profile);
  }, []);

  const reset = useCallback((providerId: string) => {
    const defaultBehavior = getDefaultProviderBehavior(providerId);
    if (!defaultBehavior) {
      return;
    }

    const profile = cloneBehaviorProfile(defaultBehavior);
    setDrafts((current) => ({ ...current, [providerId]: profileControlValues(profile) }));
    setIssues((current) => {
      const { [providerId]: _removed, ...rest } = current;
      return rest;
    });
    observedRef.current[providerId] = profile;
    onChangeRef.current(providerId, profile);
  }, []);

  return { drafts, issues, change, reset };
}
