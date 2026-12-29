// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The authoring rules of a challenge.
 *
 * Each rule is checked mechanically, so a badly authored challenge is an explicit error rather than
 * something a learner discovers the hard way. The rules live in their own module so the schema
 * stays a description of the data and the rules stay a description of what makes it honest.
 */

import { SIMULATED_PROVIDERS } from "@/lib/providers/catalog";
import { validateBehaviorProfile } from "@/lib/simulation/behavior-profile";
import {
  CHALLENGE_CONTROLS,
  type Challenge,
  type ChallengeOutcome,
} from "@/lib/simulation/challenge";
import { sameOutcome } from "@/lib/simulation/challenge-outcome";
import { getTerminalStatus, isFailoverSafe, isLostStatus } from "@/lib/simulation/delivery-state";
import {
  validateCircuitBreakerPolicyValues,
  validateRetryPolicyValues,
} from "@/lib/simulation/policy-validation";
import { MAX_SIMULATION_SEED } from "@/lib/simulation/random";
import { isSimulationScenarioId } from "@/lib/simulation/scenarios";

/**
 * Checks one challenge against the authoring rules.
 *
 * The function returns every problem it finds, so an author sees all of them at once instead of
 * one per attempt. An empty list means the challenge is well formed.
 */
export function validateChallenge(challenge: Challenge): string[] {
  const issues: string[] = [];

  checkText(challenge.id, "The challenge needs an identifier.", issues);
  checkText(challenge.version, "The challenge needs a version.", issues);
  checkText(challenge.title, "The challenge needs a title.", issues);
  checkText(challenge.learningObjective, "The challenge needs a learning objective.", issues);
  checkText(challenge.premise, "The challenge needs a premise.", issues);
  checkText(challenge.tradeOff, "The challenge needs a trade-off explanation.", issues);

  if (challenge.simulationRules.length === 0) {
    issues.push("The challenge needs at least one simulation rule.");
  }
  for (const [index, rule] of challenge.simulationRules.entries()) {
    checkText(rule, `The simulation rule ${index + 1} must not be empty.`, issues);
  }

  if (!isSimulationScenarioId(challenge.scenarioId)) {
    issues.push(`The scenario "${challenge.scenarioId}" does not exist.`);
  }

  if (
    !Number.isInteger(challenge.seed) ||
    challenge.seed < 0 ||
    challenge.seed > MAX_SIMULATION_SEED
  ) {
    issues.push(`The seed must be a whole number from 0 to ${MAX_SIMULATION_SEED}.`);
  }

  issues.push(...checkRoute(challenge));
  issues.push(...checkControls(challenge));
  issues.push(...checkOutcomes(challenge));
  issues.push(...checkScore(challenge));
  issues.push(...checkScoredOutcomes(challenge));
  issues.push(...checkHints(challenge));
  issues.push(...checkPolicies(challenge));

  return issues;
}

/**
 * Checks the policies a challenge starts with.
 *
 * The policies use the engine's own limits, so a challenge can never carry a policy the engine
 * would reject. A challenge does not get its own rules: it uses the same ones.
 */
function checkPolicies(challenge: Challenge): string[] {
  return [
    ...validateRetryPolicyValues(challenge.retryPolicy),
    ...validateCircuitBreakerPolicyValues(challenge.circuitBreakerPolicy),
  ];
}

/** Checks the route of a challenge. */
export function checkRoute(challenge: Challenge): string[] {
  const issues: string[] = [];

  if (challenge.route.length === 0) {
    issues.push("The challenge needs at least one provider in its route.");
    return issues;
  }

  const providerIds = new Set<string>();
  const priorities = new Set<number>();

  for (const [index, entry] of challenge.route.entries()) {
    const label = `The route entry ${index + 1}`;

    if (!SIMULATED_PROVIDERS.some((provider) => provider.id === entry.providerId)) {
      issues.push(`${label} names a provider that does not exist: "${entry.providerId}".`);
      continue;
    }

    if (providerIds.has(entry.providerId)) {
      issues.push(`${label} repeats the provider "${entry.providerId}".`);
    }
    providerIds.add(entry.providerId);

    if (!Number.isInteger(entry.priority) || entry.priority < 1) {
      issues.push(`${label} must have a priority of at least 1.`);
    } else if (priorities.has(entry.priority)) {
      issues.push(`${label} repeats the priority ${entry.priority}.`);
    } else {
      priorities.add(entry.priority);
    }

    if (entry.behavior) {
      issues.push(...validateBehaviorProfile(entry.behavior, `${label} behavior profile`));
    }
  }

  return issues;
}

/** Checks the controls a challenge allows. */
export function checkControls(challenge: Challenge): string[] {
  const issues: string[] = [];

  for (const control of challenge.availableControls) {
    if (!CHALLENGE_CONTROLS.includes(control)) {
      issues.push(`The control "${control}" is not a control a challenge can allow.`);
    }
  }

  return issues;
}

/**
 * Checks the outcomes of a challenge.
 *
 * The checks keep the outcomes honest: an outcome may only attempt providers the route holds, two
 * outcomes may not describe the same run, an acceptance may never claim a confirmed delivery, and
 * an ambiguous outcome has to say what the duplicate risk means.
 */
export function checkOutcomes(challenge: Challenge): string[] {
  const issues: string[] = [];
  const routeProviderIds = new Set(challenge.route.map((entry) => entry.providerId));
  const seen: ChallengeOutcome[] = [];

  for (const [index, outcome] of [
    challenge.expectedOutcome,
    ...challenge.acceptableOutcomes,
  ].entries()) {
    const label = outcomeLabel(index);

    checkText(outcome.explanation, `${label} needs an explanation.`, issues);

    for (const providerId of outcome.attemptedProviderIds) {
      if (!routeProviderIds.has(providerId)) {
        issues.push(`${label} attempts "${providerId}", which is not in the challenge's route.`);
      }
    }

    if (outcome.finalProviderId !== undefined && !routeProviderIds.has(outcome.finalProviderId)) {
      issues.push(`${label} ends on "${outcome.finalProviderId}", which is not in the route.`);
    }

    issues.push(...checkAttemptStates(outcome, label));

    if (outcome.status === "simulated-provider-accepted" && /confirm/i.test(outcome.explanation)) {
      issues.push(
        `${label} describes an acceptance, so its explanation must not claim a confirmed delivery.`,
      );
    }

    if (outcome.status === "simulated-ambiguous" && !mentionsUncertainty(outcome.explanation)) {
      issues.push(
        `${label} describes an ambiguous outcome, so its explanation must say that the route stopped or that the duplicate risk remains.`,
      );
    }

    if (seen.some((other) => sameOutcome(other, outcome))) {
      issues.push(`${label} describes the same run as another outcome of this challenge.`);
    }
    seen.push(outcome);
  }

  return issues;
}

/**
 * Checks the delivery states of an outcome's attempts.
 *
 * The states make the engine's safety invariant checkable at authoring time: only a definitive,
 * non-delivering attempt may be followed by another attempt, and the last attempt's state must
 * produce the status the outcome names. A challenge can therefore never score a run that failed
 * over after an acceptance or an ambiguous result.
 */
function checkAttemptStates(outcome: ChallengeOutcome, label: string): string[] {
  const issues: string[] = [];

  if (outcome.attemptStates.length !== outcome.attemptedProviderIds.length) {
    issues.push(`${label} names a delivery state for every attempt it lists.`);
    return issues;
  }

  outcome.attemptStates.forEach((state, index) => {
    const isLast = index === outcome.attemptStates.length - 1;
    if (!isLast && !isFailoverSafe(state)) {
      issues.push(
        `${label} continues the route after attempt ${index + 1} reached "${state}", which is not a definitive, non-delivering outcome.`,
      );
    }
  });

  const lastState = outcome.attemptStates[outcome.attemptStates.length - 1];
  if (lastState && getTerminalStatus(lastState) !== outcome.status) {
    issues.push(
      `${label} names the status "${outcome.status}", which the last attempt does not produce.`,
    );
  }

  return issues;
}

/** Checks the score of a challenge. */
export function checkScore(challenge: Challenge): string[] {
  const issues: string[] = [];
  const score = challenge.score;

  if (!score) {
    return issues;
  }

  if (!Number.isInteger(score.expectedPoints) || score.expectedPoints <= 0) {
    issues.push("The score must award at least one point for the expected outcome.");
  }
  if (!Number.isInteger(score.acceptablePoints) || score.acceptablePoints < 0) {
    issues.push("The score must award zero or more points for an acceptable outcome.");
  }
  if (score.expectedPoints <= score.acceptablePoints) {
    issues.push(
      "The score must award more points for the expected outcome than for an acceptable one.",
    );
  }

  return issues;
}

/** Allows a score to reward only a run that did not lose the message. */
export function checkScoredOutcomes(challenge: Challenge): string[] {
  if (!challenge.score) {
    return [];
  }

  const issues: string[] = [];

  for (const [index, outcome] of [
    challenge.expectedOutcome,
    ...challenge.acceptableOutcomes,
  ].entries()) {
    if (isLostStatus(outcome.status)) {
      issues.push(
        `${outcomeLabel(index)} scores a run that lost the message, so the challenge must not award points for it.`,
      );
    }
  }

  return issues;
}

/** Names an outcome in an authoring error. */
export function outcomeLabel(index: number): string {
  return index === 0 ? "The expected outcome" : `The acceptable outcome ${index}`;
}

/** Checks the hints of a challenge. */
export function checkHints(challenge: Challenge): string[] {
  const issues: string[] = [];

  for (const [index, hint] of (challenge.hints ?? []).entries()) {
    checkText(hint.title, `The hint ${index + 1} needs a title.`, issues);
    checkText(hint.body, `The hint ${index + 1} needs a body.`, issues);
  }

  return issues;
}

/** Records a problem when a piece of text is empty. */
export function checkText(value: string, message: string, issues: string[]): void {
  if (value.trim().length === 0) {
    issues.push(message);
  }
}

/** Whether an explanation says what happened to an uncertain outcome. */
function mentionsUncertainty(explanation: string): boolean {
  return /stop|risk|duplicate|unknown|not confirm/i.test(explanation);
}
