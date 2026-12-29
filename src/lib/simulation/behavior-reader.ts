// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The bounded reader of an untrusted provider behavior profile.
 *
 * The reader lives in the simulation layer so every caller — the versioned run-history document
 * and the browser-local preference record — reads a profile the same way. A profile is only
 * accepted when every field has the expected type and the profile as a whole satisfies the rules
 * the engine enforces.
 */

import {
  ERROR_MIX_CATEGORIES,
  MAX_LATENCY_MS,
  validateBehaviorProfile,
} from "@/lib/simulation/behavior-profile";
import type { ProviderBehaviorProfile } from "@/lib/simulation/types";

/** The longest failure mix a profile may describe. */
const MAX_FAILURES = 16;

type FailureCategory = ProviderBehaviorProfile["errorMix"][number]["category"];

export type BehaviorReadResult =
  { ok: true; profile: ProviderBehaviorProfile } | { ok: false; issues: string[] };

/**
 * Reads a behavior profile from an untrusted value.
 *
 * The function never throws and never substitutes a default: it returns the profile the engine can
 * use, or the list of problems that make the value unusable.
 */
export function readBehaviorProfile(value: unknown, label: string): BehaviorReadResult {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ok: false, issues: [`${label} must be an object.`] };
  }

  const candidate = value as Record<string, unknown>;
  if (typeof candidate.availability !== "number" || typeof candidate.reliability !== "number") {
    return {
      ok: false,
      issues: [`${label} must have a numeric availability and a numeric reliability.`],
    };
  }

  const latency = readLatency(candidate.latency);
  if (!latency) {
    return { ok: false, issues: [`${label} must have a latency range in whole milliseconds.`] };
  }

  const errorMix = readErrorMix(candidate.errorMix);
  if (!errorMix) {
    return { ok: false, issues: [`${label} must have a failure mix the engine can use.`] };
  }

  const rateLimit = readRateLimit(candidate.rateLimit);
  if (rateLimit === null) {
    return { ok: false, issues: [`${label} has an unusable rate limit.`] };
  }

  const quota = readQuota(candidate.quota);
  if (quota === null) {
    return { ok: false, issues: [`${label} has an unusable quota.`] };
  }

  const profile: ProviderBehaviorProfile = {
    availability: candidate.availability,
    reliability: candidate.reliability,
    errorMix,
    latency,
    ...(rateLimit ? { rateLimit } : {}),
    ...(quota ? { quota } : {}),
  };

  const issues = validateBehaviorProfile(profile, label);
  return issues.length > 0 ? { ok: false, issues } : { ok: true, profile };
}

function readLatency(value: unknown): { minMs: number; maxMs: number } | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }

  const latency = value as Record<string, unknown>;
  if (typeof latency.minMs !== "number" || typeof latency.maxMs !== "number") {
    return undefined;
  }
  if (!Number.isInteger(latency.minMs) || !Number.isInteger(latency.maxMs)) {
    return undefined;
  }
  if (latency.minMs < 0 || latency.maxMs < 0 || latency.maxMs > MAX_LATENCY_MS) {
    return undefined;
  }
  if (latency.minMs > latency.maxMs) {
    return undefined;
  }

  return { minMs: latency.minMs, maxMs: latency.maxMs };
}

function readErrorMix(
  value: unknown,
): readonly { category: FailureCategory; weight: number }[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_FAILURES) {
    return undefined;
  }

  const entries: { category: FailureCategory; weight: number }[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      return undefined;
    }
    const candidate = entry as Record<string, unknown>;
    if (typeof candidate.category !== "string") {
      return undefined;
    }
    const category = candidate.category as FailureCategory;
    if (!ERROR_MIX_CATEGORIES.includes(category)) {
      return undefined;
    }
    if (typeof candidate.weight !== "number" || !Number.isFinite(candidate.weight)) {
      return undefined;
    }
    entries.push({ category, weight: candidate.weight });
  }

  return entries;
}

function readRateLimit(value: unknown): { limit: number; windowMs: number } | undefined | null {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  const rateLimit = value as Record<string, unknown>;
  if (
    typeof rateLimit.limit !== "number" ||
    typeof rateLimit.windowMs !== "number" ||
    !Number.isInteger(rateLimit.limit) ||
    !Number.isInteger(rateLimit.windowMs)
  ) {
    return null;
  }
  return { limit: rateLimit.limit, windowMs: rateLimit.windowMs };
}

function readQuota(value: unknown): { limit: number } | undefined | null {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  const quota = value as Record<string, unknown>;
  if (typeof quota.limit !== "number" || !Number.isInteger(quota.limit)) {
    return null;
  }
  return { limit: quota.limit };
}
