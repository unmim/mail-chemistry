// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The rules of a provider behavior profile.
 *
 * The checks live in their own module so the engine, the playground's profile editor, and the
 * browser-local preference reader all enforce exactly the same limits. A profile that passes here
 * can never make the engine produce an invalid result.
 */

import type { FailureCategory, ProviderBehaviorProfile } from "@/lib/simulation/types";

/** The longest simulated response time a profile may describe. */
export const MAX_LATENCY_MS = 3_600_000;

/**
 * The categories a provider failure mix may contain.
 *
 * `none` is excluded because a confirmed delivery is modeled by the reliability of the provider,
 * and `unavailable` is excluded because an unreachable provider is modeled by its availability.
 */
export const ERROR_MIX_CATEGORIES: readonly FailureCategory[] = [
  "network",
  "rate-limit",
  "provider-error",
  "quota-exhausted",
  "delivery-failure",
  "accepted-unconfirmed",
  "timeout",
  "unknown",
];

/**
 * Checks one behavior profile.
 *
 * The function returns every problem it finds, so a caller can show all of them at once instead
 * of one per attempt.
 */
export function validateBehaviorProfile(
  profile: ProviderBehaviorProfile,
  label = "The provider behavior profile",
): string[] {
  const issues: string[] = [];

  if (!isProbability(profile.availability)) {
    issues.push(`${label} must have an availability from 0 to 1.`);
  }
  if (!isProbability(profile.reliability)) {
    issues.push(`${label} must have a reliability from 0 to 1.`);
  }

  if (profile.errorMix.length === 0) {
    issues.push(`${label} must define at least one failure category.`);
  }
  for (const [index, entry] of profile.errorMix.entries()) {
    if (!ERROR_MIX_CATEGORIES.includes(entry.category)) {
      issues.push(
        `${label} failure ${index + 1} uses a category the failure mix cannot contain. Use a definitive, ambiguous, or post-acceptance failure instead.`,
      );
    }
    if (!Number.isFinite(entry.weight) || entry.weight <= 0) {
      issues.push(`${label} failure ${index + 1} must have a positive weight.`);
    }
  }

  validateLatency(label, profile, issues);
  validateRateLimit(label, profile, issues);
  validateQuota(label, profile, issues);

  return issues;
}

/**
 * Compares two behavior profiles.
 *
 * The playground uses the comparison to tell an edited profile from the catalog's own profile, so
 * only the differences that matter to a simulated run are compared.
 */
export function sameBehaviorProfile(
  left: ProviderBehaviorProfile | undefined,
  right: ProviderBehaviorProfile | undefined,
): boolean {
  if (!left || !right) {
    return left === right;
  }
  if (left.availability !== right.availability || left.reliability !== right.reliability) {
    return false;
  }
  if (left.latency.minMs !== right.latency.minMs || left.latency.maxMs !== right.latency.maxMs) {
    return false;
  }
  if (!sameRateLimit(left.rateLimit, right.rateLimit)) {
    return false;
  }
  if (left.quota?.limit !== right.quota?.limit) {
    return false;
  }
  if (left.errorMix.length !== right.errorMix.length) {
    return false;
  }

  return left.errorMix.every(
    (entry, index) =>
      entry.category === right.errorMix[index]?.category &&
      entry.weight === right.errorMix[index]?.weight,
  );
}

/**
 * Copies a behavior profile.
 *
 * The catalog's profiles are shared constants, so a copy keeps an edited profile from changing
 * the catalog's own profile.
 */
export function cloneBehaviorProfile(profile: ProviderBehaviorProfile): ProviderBehaviorProfile {
  return {
    ...profile,
    errorMix: profile.errorMix.map((entry) => ({ ...entry })),
    ...(profile.rateLimit ? { rateLimit: { ...profile.rateLimit } } : {}),
    ...(profile.quota ? { quota: { ...profile.quota } } : {}),
  };
}

function sameRateLimit(
  left: ProviderBehaviorProfile["rateLimit"],
  right: ProviderBehaviorProfile["rateLimit"],
): boolean {
  if (!left || !right) {
    return left === right;
  }
  return left.limit === right.limit && left.windowMs === right.windowMs;
}

function validateLatency(label: string, profile: ProviderBehaviorProfile, issues: string[]): void {
  const { minMs, maxMs } = profile.latency;
  if (!isMilliseconds(minMs) || !isMilliseconds(maxMs)) {
    issues.push(`${label} must have a latency range in whole milliseconds.`);
    return;
  }
  if (minMs > maxMs) {
    issues.push(`${label} must not have a minimum latency above its maximum latency.`);
  }
  if (maxMs > MAX_LATENCY_MS) {
    issues.push(`${label} latency must not exceed ${MAX_LATENCY_MS} milliseconds.`);
  }
}

function validateRateLimit(
  label: string,
  profile: ProviderBehaviorProfile,
  issues: string[],
): void {
  if (profile.rateLimit === undefined) {
    return;
  }
  if (!Number.isInteger(profile.rateLimit.limit) || profile.rateLimit.limit < 0) {
    issues.push(`${label} rate limit must allow zero or more requests per window.`);
  }
  if (!isMilliseconds(profile.rateLimit.windowMs) || profile.rateLimit.windowMs === 0) {
    issues.push(`${label} rate limit window must be a positive number of milliseconds.`);
  }
}

function validateQuota(label: string, profile: ProviderBehaviorProfile, issues: string[]): void {
  if (profile.quota === undefined) {
    return;
  }
  if (!Number.isInteger(profile.quota.limit) || profile.quota.limit < 0) {
    issues.push(`${label} quota must allow zero or more messages.`);
  }
}

function isProbability(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

function isMilliseconds(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_LATENCY_MS;
}
