// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The reader of a stored provider behavior profile.
 *
 * The stored value is untrusted input, so the profile is read through the shared bounded reader in
 * the simulation layer. An unusable profile is dropped instead of the whole preference record.
 */

import { readBehaviorProfile } from "@/lib/simulation/behavior-reader";
import type { ProviderBehaviorProfile } from "@/lib/simulation/types";

export function parseStoredBehavior(value: unknown): ProviderBehaviorProfile | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  const read = readBehaviorProfile(value, "The stored provider behavior profile");
  return read.ok ? read.profile : undefined;
}
