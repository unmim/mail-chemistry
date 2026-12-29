// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The versioned challenge document format.
 *
 * A challenge document is a JSON object that names its format and its format version and carries
 * the challenge itself. The version travels with the data, so an old file is never silently
 * reinterpreted as a new one, and every parsed document is validated field by field against the
 * authoring rules before it can be read as a challenge.
 */

import {
  CHALLENGE_DOCUMENT_FORMAT,
  CHALLENGE_FORMAT_VERSION,
  readArray,
  readBoolean,
  readDocumentPayload,
  readEnum,
  readInteger,
  readRecord,
  readString,
  SimulationDocumentError,
} from "@/lib/simulation/document";
import { readBehaviorProfile } from "@/lib/simulation/behavior-reader";
import {
  CHALLENGE_CONTROLS,
  type Challenge,
  type ChallengeHint,
  type ChallengeOutcome,
  type ChallengeRouteEntry,
  type ChallengeScore,
} from "@/lib/simulation/challenge";
import { validateChallenge } from "@/lib/simulation/challenge-rules";
import { DELIVERY_STATES, SIMULATION_STATUSES } from "@/lib/simulation/types";

/** The shape of a serialized challenge document. */
export interface ChallengeDocument {
  format: typeof CHALLENGE_DOCUMENT_FORMAT;
  formatVersion: string;
  challenge: Challenge;
}

const MAX_ROUTE_ENTRIES = 20;
const MAX_CONTROLS = 10;
const MAX_RULES = 20;
const MAX_OUTCOMES = 10;
const MAX_ATTEMPTED_PROVIDERS = 20;
const MAX_HINTS = 10;
const MAX_ID_LENGTH = 100;
const MAX_NAME_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 2_000;
const MAX_VERSION_LENGTH = 50;

/**
 * Wraps a challenge in its versioned document.
 *
 * The challenge is read back through the strict parser, so the document is canonical: the same
 * challenge always produces the same fields in the same order, and a challenge that breaks the
 * authoring rules produces an explicit error instead of a broken document.
 */
export function serializeChallenge(challenge: Challenge): ChallengeDocument {
  const document: ChallengeDocument = {
    format: CHALLENGE_DOCUMENT_FORMAT,
    formatVersion: CHALLENGE_FORMAT_VERSION,
    challenge,
  };

  try {
    const payload = JSON.parse(JSON.stringify(document.challenge)) as Record<string, unknown>;
    return { ...document, challenge: parseChallengePayload(payload) };
  } catch (error: unknown) {
    throw new SimulationDocumentError(
      `The challenge cannot be serialized: ${error instanceof Error ? error.message : "unknown problem"}`,
    );
  }
}

/**
 * Reads a challenge document.
 *
 * The function throws a `SimulationDocumentError` for a malformed, unsupported, or invalid
 * document. It never returns a partially valid challenge.
 */
export function parseChallenge(raw: string): Challenge {
  const payload = readDocumentPayload(
    raw,
    CHALLENGE_DOCUMENT_FORMAT,
    CHALLENGE_FORMAT_VERSION,
    "challenge",
  );
  return parseChallengePayload(payload);
}

/**
 * Reads a challenge from an already validated payload.
 *
 * The function is the shared reader of a challenge, so a challenge nested in another document is
 * read exactly like a challenge in a document of its own.
 */
export function parseChallengePayload(payload: Record<string, unknown>): Challenge {
  const challenge: Challenge = {
    id: readString(payload.id, "challenge id", MAX_ID_LENGTH),
    version: readString(payload.version, "challenge version", MAX_VERSION_LENGTH),
    title: readString(payload.title, "challenge title", MAX_NAME_LENGTH),
    learningObjective: readString(
      payload.learningObjective,
      "challenge learning objective",
      MAX_DESCRIPTION_LENGTH,
    ),
    premise: readString(payload.premise, "challenge premise", MAX_DESCRIPTION_LENGTH),
    scenarioId: readString(payload.scenarioId, "challenge scenario id", MAX_ID_LENGTH),
    seed: readInteger(payload.seed, "challenge seed", 0),
    route: readArray(payload.route, "challenge route", MAX_ROUTE_ENTRIES).map((entry, index) =>
      parseRouteEntry(entry, `challenge route entry ${index + 1}`),
    ),
    availableControls: readArray(
      payload.availableControls,
      "challenge available controls",
      MAX_CONTROLS,
    ).map((control, index) =>
      readEnum(control, `challenge available control ${index + 1}`, CHALLENGE_CONTROLS),
    ),
    simulationRules: readArray(
      payload.simulationRules,
      "challenge simulation rules",
      MAX_RULES,
    ).map((rule, index) =>
      readString(rule, `challenge simulation rule ${index + 1}`, MAX_DESCRIPTION_LENGTH),
    ),
    expectedOutcome: parseOutcome(payload.expectedOutcome, "challenge expected outcome"),
    acceptableOutcomes: readArray(
      payload.acceptableOutcomes,
      "challenge acceptable outcomes",
      MAX_OUTCOMES,
    ).map((outcome, index) => parseOutcome(outcome, `challenge acceptable outcome ${index + 1}`)),
    tradeOff: readString(payload.tradeOff, "challenge trade-off", MAX_DESCRIPTION_LENGTH),
    ...(payload.score === undefined ? {} : { score: parseScore(payload.score) }),
    ...(payload.hints === undefined
      ? {}
      : {
          hints: readArray(payload.hints, "challenge hints", MAX_HINTS).map((hint, index) =>
            parseHint(hint, `challenge hint ${index + 1}`),
          ),
        }),
    ...(payload.retryPolicy === undefined
      ? {}
      : { retryPolicy: parseRetryPolicy(payload.retryPolicy) }),
    ...(payload.circuitBreakerPolicy === undefined
      ? {}
      : { circuitBreakerPolicy: parseCircuitPolicy(payload.circuitBreakerPolicy) }),
  };

  const issues = validateChallenge(challenge);
  if (issues.length > 0) {
    throw new SimulationDocumentError(
      `The challenge document is not valid: ${issues.join("; ")}`,
      issues,
    );
  }

  return challenge;
}

function parseRouteEntry(value: unknown, label: string): ChallengeRouteEntry {
  const entry = readRecord(value, label);
  const routeEntry: ChallengeRouteEntry = {
    providerId: readString(entry.providerId, `${label} provider id`, MAX_ID_LENGTH),
    enabled: readBoolean(entry.enabled, `${label} enabled`),
    priority: readInteger(entry.priority, `${label} priority`, 1),
  };

  if (entry.behavior === undefined || entry.behavior === null) {
    return routeEntry;
  }

  const behavior = readBehaviorProfile(entry.behavior, `${label} behavior profile`);
  if (!behavior.ok) {
    throw new SimulationDocumentError(behavior.issues.join(" "));
  }

  return { ...routeEntry, behavior: behavior.profile };
}

function parseOutcome(value: unknown, label: string): ChallengeOutcome {
  const outcome = readRecord(value, label);
  const parsed: ChallengeOutcome = {
    status: readEnum(outcome.status, `${label} status`, SIMULATION_STATUSES),
    attemptedProviderIds: readArray(
      outcome.attemptedProviderIds,
      `${label} attempted providers`,
      MAX_ATTEMPTED_PROVIDERS,
    ).map((providerId, index) =>
      readString(providerId, `${label} attempted provider ${index + 1}`, MAX_ID_LENGTH),
    ),
    attemptStates: readArray(
      outcome.attemptStates,
      `${label} attempt states`,
      MAX_ATTEMPTED_PROVIDERS,
    ).map((state, index) =>
      readEnum(state, `${label} attempt state ${index + 1}`, DELIVERY_STATES),
    ),
    explanation: readString(outcome.explanation, `${label} explanation`, MAX_DESCRIPTION_LENGTH),
  };

  if (outcome.finalProviderId !== undefined && outcome.finalProviderId !== null) {
    parsed.finalProviderId = readString(
      outcome.finalProviderId,
      `${label} final provider id`,
      MAX_ID_LENGTH,
    );
  }

  return parsed;
}

function parseScore(value: unknown): ChallengeScore {
  const score = readRecord(value, "challenge score");
  return {
    expectedPoints: readInteger(score.expectedPoints, "challenge expected points", 0),
    acceptablePoints: readInteger(score.acceptablePoints, "challenge acceptable points", 0),
  };
}
function parseHint(value: unknown, label: string): ChallengeHint {
  const hint = readRecord(value, label);
  return {
    title: readString(hint.title, `${label} title`, MAX_NAME_LENGTH),
    body: readString(hint.body, `${label} body`, MAX_DESCRIPTION_LENGTH),
  };
}

function parseRetryPolicy(value: unknown): {
  maxRetries: number;
  backoffMs: number;
  jitterMs: number;
  retryAmbiguousWithIdempotency: boolean;
} {
  const policy = readRecord(value, "challenge retry policy");
  return {
    maxRetries: readInteger(policy.maxRetries, "challenge retry limit", 0),
    backoffMs: readInteger(policy.backoffMs, "challenge retry backoff", 0),
    jitterMs: readInteger(policy.jitterMs, "challenge retry jitter", 0),
    retryAmbiguousWithIdempotency: readBoolean(
      policy.retryAmbiguousWithIdempotency,
      "challenge idempotency-protected retry",
    ),
  };
}

function parseCircuitPolicy(value: unknown): {
  enabled: boolean;
  failureThreshold: number;
  recoveryTimeoutMs: number;
  successThreshold: number;
} {
  const policy = readRecord(value, "challenge circuit breaker policy");
  return {
    enabled: readBoolean(policy.enabled, "challenge circuit breaker setting"),
    failureThreshold: readInteger(policy.failureThreshold, "challenge failure threshold", 1),
    recoveryTimeoutMs: readInteger(policy.recoveryTimeoutMs, "challenge recovery timeout", 0),
    successThreshold: readInteger(policy.successThreshold, "challenge success threshold", 1),
  };
}
