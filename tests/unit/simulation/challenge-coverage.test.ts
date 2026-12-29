// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The coverage of the authored challenges.
 *
 * A challenge describes the runs its controls can reach. The authoring rules can check one
 * challenge on its own, but they cannot see the engine, so they cannot tell whether the outcomes it
 * describes are the runs a learner can actually produce. This suite closes that gap: it enumerates
 * the route orders, the enablement subsets, and the retry settings the allowed controls permit,
 * runs the engine on every one of them, and reports a safe run the challenge cannot score or an
 * authored outcome no permitted run can reach.
 *
 * A challenge may only allow a control this suite enumerates. The seed, the circuit breaker, and an
 * edited provider profile can change a run in ways the enumeration does not model, so a challenge
 * that offers one of them fails the first check instead of passing unverified.
 */

import { beforeAll, describe, expect, it } from "vitest";
import type { Challenge, ChallengeControl, ChallengeOutcome } from "@/lib/simulation/challenge";
import { evaluateChallenge, sameOutcome } from "@/lib/simulation/challenge-outcome";
import { challengeProviders, challengeRequest } from "@/lib/simulation/challenge-run";
import { outcomeLabel } from "@/lib/simulation/challenge-rules";
import { getIncidentChallenge, INCIDENT_CHALLENGES } from "@/lib/simulation/challenges";
import { isLostStatus } from "@/lib/simulation/delivery-state";
import { simulateFailover } from "@/lib/simulation/engine";
import { MAX_BACKOFF_MS, MAX_RETRIES } from "@/lib/simulation/retry";
import type { ProviderConfig, ResolvedRetryPolicy, SimulationResult } from "@/lib/simulation/types";

/** The controls whose reachable runs the enumeration below describes. */
const COVERED_CONTROLS: readonly ChallengeControl[] = [
  "provider-order",
  "provider-enablement",
  "retry-policy",
];

interface CoverageReport {
  /** Safe runs the challenge cannot score. */
  uncovered: string[];
  /** Lost runs the challenge still scores. */
  scoredLosses: string[];
  /** Authored outcomes no permitted run reaches. */
  unreachable: string[];
}

const reports = new Map<string, CoverageReport>();

beforeAll(() => {
  for (const challenge of INCIDENT_CHALLENGES) {
    reports.set(challenge.id, analyse(challenge));
  }
});

describe("the authored challenge coverage", () => {
  it("only offers controls the coverage check enumerates", () => {
    for (const challenge of INCIDENT_CHALLENGES) {
      for (const control of challenge.availableControls) {
        expect(COVERED_CONTROLS).toContain(control);
      }
    }
  });

  it("scores every safe run the allowed controls can reach", () => {
    expect(collect((challenge) => reportFor(challenge).uncovered)).toEqual([]);
  });

  it("never scores a run that lost the message", () => {
    expect(collect((challenge) => reportFor(challenge).scoredLosses)).toEqual([]);
  });

  it("describes no outcome the allowed controls cannot reach", () => {
    expect(collect((challenge) => reportFor(challenge).unreachable)).toEqual([]);
  });

  it("keeps the throttling cool-down longer than the retry control can bridge", () => {
    expect(
      getIncidentChallenge("primary-throttle")?.circuitBreakerPolicy?.recoveryTimeoutMs,
    ).toBeGreaterThan(2 * MAX_BACKOFF_MS);
  });
});

/** Reads the report of one authored challenge. */
function reportFor(challenge: Challenge): CoverageReport {
  const report = reports.get(challenge.id);
  if (!report) {
    throw new Error(`No coverage report for "${challenge.id}".`);
  }
  return report;
}

/** Prefixes every problem of every challenge with the challenge it belongs to. */
function collect(select: (challenge: Challenge) => readonly string[]): string[] {
  return INCIDENT_CHALLENGES.flatMap((challenge) =>
    select(challenge).map((message) => `${challenge.id}: ${message}`),
  );
}

/**
 * Simulates every run the allowed controls can reach.
 *
 * The route orders and the enablement subsets are swept in full. The retry settings are swept at
 * the ends of each range, because a delay only reaches the route through the circuit-breaker
 * cool-down, which is monotone in it: a run in the middle of a range behaves like one of its ends.
 */
function analyse(challenge: Challenge): CoverageReport {
  const report: CoverageReport = { uncovered: [], scoredLosses: [], unreachable: [] };
  const built = challengeRequest(challenge);
  if (!built.ok) {
    report.unreachable.push(built.message);
    return report;
  }

  const reached: ChallengeOutcome[] = [];
  const seen = new Set<string>();

  for (const providers of routeConfigurations(challenge)) {
    for (const retryPolicy of retryVariants(challenge)) {
      const result = simulateFailover({
        ...built.request,
        providers,
        ...(retryPolicy ? { retryPolicy } : {}),
      });
      const description = describeRun(result);

      if (evaluateChallenge(challenge, result).points > 0) {
        if (isLostStatus(result.status)) {
          report.scoredLosses.push(description);
        }
        if (!seen.has(description)) {
          seen.add(description);
          reached.push(describeOutcome(result));
        }
        continue;
      }

      if (!isLostStatus(result.status)) {
        report.uncovered.push(description);
      }
    }
  }

  for (const [index, outcome] of authoredOutcomes(challenge).entries()) {
    if (!reached.some((run) => sameOutcome(run, outcome))) {
      report.unreachable.push(
        `${outcomeLabel(index)} describes a run the allowed controls cannot reach.`,
      );
    }
  }

  return {
    uncovered: [...new Set(report.uncovered)],
    scoredLosses: [...new Set(report.scoredLosses)],
    unreachable: [...new Set(report.unreachable)],
  };
}

/** Every provider order the challenge allows. */
function routeConfigurations(challenge: Challenge): ProviderConfig[][] {
  const authored = [...challengeProviders(challenge)].sort(
    (left, right) => left.priority - right.priority,
  );
  const orders = challenge.availableControls.includes("provider-order")
    ? permutations(authored)
    : [authored];
  const enablements = reachableEnablement(challenge, authored);

  return orders.flatMap((order) =>
    enablements.map((enabled) =>
      order.map((provider, position) => ({
        ...provider,
        enabled: enabled.has(provider.id),
        priority: position + 1,
      })),
    ),
  );
}

/** Every enablement subset the challenge allows. */
function reachableEnablement(
  challenge: Challenge,
  providers: readonly ProviderConfig[],
): ReadonlySet<string>[] {
  const authoredEnabled = providers
    .filter((provider) => provider.enabled)
    .map((provider) => provider.id);

  if (!challenge.availableControls.includes("provider-enablement")) {
    return [new Set(authoredEnabled)];
  }

  return Array.from(
    { length: 2 ** providers.length },
    (_, mask) =>
      new Set(
        providers.filter((_, index) => (mask & (1 << index)) !== 0).map((provider) => provider.id),
      ),
  );
}

/** Every retry setting the challenge allows. */
function retryVariants(challenge: Challenge): Array<ResolvedRetryPolicy | undefined> {
  if (!challenge.availableControls.includes("retry-policy")) {
    return [undefined];
  }

  const variants: ResolvedRetryPolicy[] = [];
  for (let maxRetries = 0; maxRetries <= MAX_RETRIES; maxRetries += 1) {
    for (const backoffMs of [0, MAX_BACKOFF_MS]) {
      for (const jitterMs of [0, MAX_BACKOFF_MS]) {
        for (const retryAmbiguousWithIdempotency of [false, true]) {
          variants.push({ maxRetries, backoffMs, jitterMs, retryAmbiguousWithIdempotency });
        }
      }
    }
  }

  return variants;
}

/** Every outcome the challenge describes. */
function authoredOutcomes(challenge: Challenge): ChallengeOutcome[] {
  return [challenge.expectedOutcome, ...challenge.acceptableOutcomes];
}

/** Describes a recorded run in a report. */
function describeRun(result: SimulationResult): string {
  const attempts = result.attempts
    .map((attempt) => `${attempt.providerId}:${attempt.deliveryState}`)
    .join(" > ");

  return `${attempts.length > 0 ? attempts : "no attempt"} (${result.status})`;
}

/** Turns a recorded run into the outcome shape the comparison reads. */
function describeOutcome(result: SimulationResult): ChallengeOutcome {
  return {
    status: result.status,
    attemptedProviderIds: result.attempts.map((attempt) => attempt.providerId),
    attemptStates: result.attempts.map((attempt) => attempt.deliveryState),
    ...(result.finalProviderId !== null ? { finalProviderId: result.finalProviderId } : {}),
    explanation: result.reason,
  };
}

/** Every ordering of a list. */
function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) {
    return [items.slice()];
  }

  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [
      item,
      ...rest,
    ]),
  );
}
