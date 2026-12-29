// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The route of a simulation: which providers are eligible and in which order they are attempted.
 *
 * The engine and the validation both need the same ordering rules, so they live here once.
 */

import type { ProviderConfig } from "@/lib/simulation/types";

/** Returns the providers in ascending priority order. */
export function orderProviders(providers: readonly ProviderConfig[]): ProviderConfig[] {
  return [...providers].sort((left, right) => left.priority - right.priority);
}

/** Returns the enabled providers in ascending priority order. */
export function getEligibleProviders(providers: readonly ProviderConfig[]): ProviderConfig[] {
  return orderProviders(providers).filter((provider) => provider.enabled);
}
