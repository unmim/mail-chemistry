// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The behavior profiles the authored challenges pin.
 *
 * A challenge pins the profiles it needs, so its run is deterministic whatever seed the learner
 * picks. The profiles are the incident's starting conditions, never a rule of the engine: each one
 * is an ordinary `ProviderBehaviorProfile` the engine resolves exactly like any other.
 *
 * They live here so the challenge catalog stays the single owner of the authored *content* while
 * the shared model data stays in one place.
 */

import type { ProviderBehaviorProfile } from "@/lib/simulation/types";

/**
 * A provider that is unreachable.
 *
 * An availability of zero means the provider never answers, so the attempt is definitively
 * non-delivering and the route may safely move on.
 */
export const UNREACHABLE_PROVIDER = {
  availability: 0,
  reliability: 0,
  errorMix: [{ category: "network", weight: 1 }],
  latency: { minMs: 40, maxMs: 220 },
  rateLimit: { limit: 50, windowMs: 60_000 },
  quota: { limit: 100 },
} as const satisfies ProviderBehaviorProfile;

/**
 * A provider that always answers and always confirms.
 *
 * An availability and a reliability of one mean the outcome never depends on the seed.
 */
export const RELIABLE_PROVIDER = {
  availability: 1,
  reliability: 1,
  errorMix: [{ category: "network", weight: 1 }],
  latency: { minMs: 30, maxMs: 140 },
  rateLimit: { limit: 50, windowMs: 60_000 },
  quota: { limit: 100 },
} as const satisfies ProviderBehaviorProfile;

/**
 * A provider that answers, but refuses the message because it is throttling.
 *
 * The failure mix produces the throttle itself, so the first attempt is already refused. The rate
 * limit makes the refusal stick: the provider allows one request per window, so a retry that lands
 * inside the same window is throttled again.
 */
export const THROTTLING_PROVIDER = {
  availability: 1,
  reliability: 0,
  errorMix: [{ category: "rate-limit", weight: 1 }],
  latency: { minMs: 40, maxMs: 220 },
  rateLimit: { limit: 1, windowMs: 60_000 },
  quota: { limit: 100 },
} as const satisfies ProviderBehaviorProfile;

/**
 * A provider that answers too late, so acceptance stays unknown.
 *
 * The failure mix produces the timeout itself, so every attempt is ambiguous rather than rejected.
 * A timeout is not a refusal: the provider may already have accepted the message, which is why the
 * route stops instead of failing over.
 */
export const TIMEOUT_PROVIDER = {
  availability: 1,
  reliability: 0,
  errorMix: [{ category: "timeout", weight: 1 }],
  latency: { minMs: 2_000, maxMs: 5_000 },
  rateLimit: { limit: 50, windowMs: 60_000 },
  quota: { limit: 100 },
} as const satisfies ProviderBehaviorProfile;
