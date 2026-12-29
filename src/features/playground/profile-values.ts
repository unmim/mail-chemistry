// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The parsing of the provider profile controls.
 *
 * A profile control may hold a value the engine cannot use yet, for example while the value is
 * being typed. The parser never substitutes a safe-looking value for an invalid one: it either
 * returns the profile the engine can use, or the message that explains why it cannot.
 *
 * The parser edits the domain's own profile shape, so the playground's editor and the engine
 * always agree on what a profile means.
 */

import {
  ERROR_MIX_CATEGORIES,
  MAX_LATENCY_MS,
  validateBehaviorProfile,
} from "@/lib/simulation/behavior-profile";
import type { FailureCategory, ProviderBehaviorProfile } from "@/lib/simulation/types";

/** One failure category of the mix, with the weight the user typed. */
export interface ProfileFailureValue {
  category: FailureCategory;
  weightText: string;
}

/** What the profile controls show. */
export interface ProfileControlValues {
  /** How often the provider is reachable, in percent. */
  availabilityText: string;
  /** How often a reachable attempt confirms the simulated delivery, in percent. */
  reliabilityText: string;
  /** The fastest simulated answer, in whole milliseconds. */
  latencyMinText: string;
  /** The slowest simulated answer, in whole milliseconds. */
  latencyMaxText: string;
  /** Whether the provider throttles requests. */
  rateLimitEnabled: boolean;
  /** Requests allowed inside one window. */
  rateLimitLimitText: string;
  /** The length of the rate-limit window, in whole milliseconds. */
  rateLimitWindowText: string;
  /** Whether the provider limits the total number of messages. */
  quotaEnabled: boolean;
  /** The number of messages the provider accepts before its quota is exhausted. */
  quotaLimitText: string;
  /** The failures a reachable attempt produces when it does not confirm the delivery. */
  failures: readonly ProfileFailureValue[];
}

/** The profile of a provider as the controls show it. */
export function profileControlValues(profile: ProviderBehaviorProfile): ProfileControlValues {
  return {
    availabilityText: formatPercentText(profile.availability),
    reliabilityText: formatPercentText(profile.reliability),
    latencyMinText: String(profile.latency.minMs),
    latencyMaxText: String(profile.latency.maxMs),
    rateLimitEnabled: profile.rateLimit !== undefined,
    rateLimitLimitText: profile.rateLimit ? String(profile.rateLimit.limit) : "",
    rateLimitWindowText: profile.rateLimit ? String(profile.rateLimit.windowMs) : "",
    quotaEnabled: profile.quota !== undefined,
    quotaLimitText: profile.quota ? String(profile.quota.limit) : "",
    failures: profile.errorMix.map((entry) => ({
      category: entry.category,
      weightText: String(entry.weight),
    })),
  };
}

/**
 * Reads a profile from the control values.
 *
 * The function either returns the profile the engine can use, or the message that explains why
 * the controls cannot be used yet.
 */
export function parseProfileValues(
  values: ProfileControlValues,
): { ok: true; profile: ProviderBehaviorProfile } | { ok: false; message: string } {
  const availability = parsePercent(values.availabilityText);
  if (availability === null) {
    return { ok: false, message: "Enter an availability between 0 and 100 percent." };
  }

  const reliability = parsePercent(values.reliabilityText);
  if (reliability === null) {
    return { ok: false, message: "Enter a delivery confirmation rate between 0 and 100 percent." };
  }

  const latencyMinMs = parseWholeNumber(values.latencyMinText);
  if (latencyMinMs === null) {
    return { ok: false, message: "Enter a minimum latency in whole milliseconds." };
  }

  const latencyMaxMs = parseWholeNumber(values.latencyMaxText);
  if (latencyMaxMs === null) {
    return { ok: false, message: "Enter a maximum latency in whole milliseconds." };
  }

  const rateLimit = readRateLimit(values);
  if (!rateLimit.ok) {
    return rateLimit;
  }

  const quota = readQuota(values);
  if (!quota.ok) {
    return quota;
  }

  const errorMix = readErrorMix(values);
  if (!errorMix.ok) {
    return errorMix;
  }

  const profile: ProviderBehaviorProfile = {
    availability,
    reliability,
    errorMix: errorMix.entries,
    latency: { minMs: latencyMinMs, maxMs: latencyMaxMs },
    ...(rateLimit.limit === undefined ? {} : { rateLimit: rateLimit.limit }),
    ...(quota.limit === undefined ? {} : { quota: { limit: quota.limit } }),
  };

  const issues = validateBehaviorProfile(profile);
  if (issues.length > 0) {
    return { ok: false, message: issues.join(" ") };
  }

  return { ok: true, profile };
}

/**
 * A one-line description of the profile the controls currently describe.
 *
 * The summary says "not usable yet" when the text does not describe a profile the engine can use,
 * so the interface never shows a value the engine would reject.
 */
export function summarizeProfile(values: ProfileControlValues): string {
  const parsed = parseProfileValues(values);
  if (!parsed.ok) {
    return "Not usable yet";
  }

  const profile = parsed.profile;
  const reachable = Math.round(profile.availability * 100);
  const confirmed = Math.round(profile.reliability * 100);
  return `${reachable}% reachable, ${confirmed}% delivery confirmation, ${profile.latency.minMs} to ${profile.latency.maxMs} ms`;
}

/** Parses a percentage into a probability from 0 to 1. */
export function parsePercent(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    return null;
  }
  return value / 100;
}

/** Parses a whole, non-negative number. */
export function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

function readRateLimit(
  values: ProfileControlValues,
):
  | { ok: true; limit: { limit: number; windowMs: number } | undefined }
  | { ok: false; message: string } {
  if (!values.rateLimitEnabled) {
    return { ok: true, limit: undefined };
  }

  const limit = parseWholeNumber(values.rateLimitLimitText);
  if (limit === null) {
    return { ok: false, message: "Enter how many requests the provider accepts per window." };
  }

  const windowMs = parseWholeNumber(values.rateLimitWindowText);
  if (windowMs === null || windowMs === 0 || windowMs > MAX_LATENCY_MS) {
    return {
      ok: false,
      message: `Enter a rate-limit window of 1 to ${MAX_LATENCY_MS} milliseconds.`,
    };
  }

  return { ok: true, limit: { limit, windowMs } };
}

function readQuota(
  values: ProfileControlValues,
): { ok: true; limit: number | undefined } | { ok: false; message: string } {
  if (!values.quotaEnabled) {
    return { ok: true, limit: undefined };
  }

  const limit = parseWholeNumber(values.quotaLimitText);
  if (limit === null) {
    return { ok: false, message: "Enter how many messages the provider accepts in total." };
  }

  return { ok: true, limit };
}

function readErrorMix(
  values: ProfileControlValues,
):
  | { ok: true; entries: readonly { category: FailureCategory; weight: number }[] }
  | { ok: false; message: string } {
  if (values.failures.length === 0) {
    return { ok: false, message: "Add at least one failure the provider can produce." };
  }

  const entries: { category: FailureCategory; weight: number }[] = [];
  for (const [index, failure] of values.failures.entries()) {
    if (!ERROR_MIX_CATEGORIES.includes(failure.category)) {
      return {
        ok: false,
        message: `Failure ${index + 1} uses a category the failure mix cannot contain.`,
      };
    }

    const weight = parseWeight(failure.weightText);
    if (weight === null) {
      return { ok: false, message: `Enter a positive weight for failure ${index + 1}.` };
    }

    entries.push({ category: failure.category, weight });
  }

  return { ok: true, entries };
}

/** Parses a relative weight. A weight of 2 is twice as likely as a weight of 1. */
function parseWeight(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function formatPercentText(value: number): string {
  return String(Math.round(value * 1000) / 10);
}
