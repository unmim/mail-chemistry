// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The versioned result document format.
 *
 * A result document is a JSON object that names its format and its format version and carries the
 * record of one run. The version travels with the data, so an old file is never silently
 * reinterpreted as a new one, and every parsed document is validated field by field before it can
 * be read as a run record.
 */

import {
  readArray,
  readBoolean,
  readDocumentPayload,
  readEnum,
  readInteger,
  readNullableInteger,
  readRecord,
  readString,
  RESULT_DOCUMENT_FORMAT,
  RESULT_FORMAT_VERSION,
  SimulationDocumentError,
} from "@/lib/simulation/document";
import { parseEvent } from "@/lib/simulation/event-format";
import {
  ATTEMPT_DECISIONS,
  ATTEMPT_OUTCOMES,
  CIRCUIT_STATES,
  DELIVERY_STATES,
  FAILURE_CATEGORIES,
  FAILOVER_POLICIES,
  SIMULATION_STATUSES,
  type AttemptHistoryEntry,
  type ProviderCircuitReport,
  type SimulationResult,
} from "@/lib/simulation/types";

/** The shape of a serialized result document. */
export interface ResultDocument {
  format: typeof RESULT_DOCUMENT_FORMAT;
  formatVersion: string;
  result: SimulationResult;
}

const MAX_ATTEMPTS = 500;
const MAX_EVENTS = 2_000;
const MAX_ID_LENGTH = 100;
const MAX_NAME_LENGTH = 200;
const MAX_REASON_LENGTH = 4_000;

/**
 * Wraps a run record in its versioned document.
 *
 * The record is read back through the strict parser, so the document is canonical: the same run
 * always produces the same fields in the same order, and a record that does not match the format
 * produces an explicit error instead of a broken document.
 */
export function serializeResult(result: SimulationResult): ResultDocument {
  const document: ResultDocument = {
    format: RESULT_DOCUMENT_FORMAT,
    formatVersion: RESULT_FORMAT_VERSION,
    result,
  };

  try {
    return { ...document, result: parseResult(JSON.stringify(document)) };
  } catch (error: unknown) {
    throw new SimulationDocumentError(
      `The run record cannot be serialized: ${error instanceof Error ? error.message : "unknown problem"}`,
    );
  }
}

/**
 * Reads a result document.
 *
 * The function throws a `SimulationDocumentError` for a malformed, unsupported, or invalid
 * document. It never returns a partially valid record.
 */
export function parseResult(raw: string): SimulationResult {
  const payload = readDocumentPayload(raw, RESULT_DOCUMENT_FORMAT, RESULT_FORMAT_VERSION, "result");
  return parseResultPayload(payload);
}

/**
 * Reads a run record from an already validated payload.
 *
 * The function is the shared reader of a run record, so a record nested in another document is
 * read exactly like a record in a result document of its own.
 */
export function parseResultPayload(payload: Record<string, unknown>): SimulationResult {
  const status = readEnum(payload.status, "result status", SIMULATION_STATUSES);
  const finalProviderId =
    payload.finalProviderId === null
      ? null
      : readString(payload.finalProviderId, "result final provider id", MAX_ID_LENGTH);

  return {
    status,
    scenarioId: readString(payload.scenarioId, "result scenario id", MAX_ID_LENGTH),
    scenarioVersion: readString(payload.scenarioVersion, "result scenario version", MAX_ID_LENGTH),
    engineVersion: readString(payload.engineVersion, "result engine version", MAX_ID_LENGTH),
    policy: readEnum(payload.policy, "result policy", FAILOVER_POLICIES),
    retryPolicy: parseRetryPolicy(payload.retryPolicy),
    circuitPolicy: parseCircuitPolicy(payload.circuitPolicy),
    circuits: readArray(payload.circuits, "result circuits", MAX_ATTEMPTS).map((circuit, index) =>
      parseCircuitReport(circuit, `result circuit ${index + 1}`),
    ),
    seed: readInteger(payload.seed, "result seed", 0),
    attempts: readArray(payload.attempts, "result attempts", MAX_ATTEMPTS).map((attempt, index) =>
      parseAttempt(attempt, `result attempt ${index + 1}`),
    ),
    events: readArray(payload.events, "result events", MAX_EVENTS).map((event, index) =>
      parseEvent(event, `result event ${index + 1}`),
    ),
    totalLatencyMs: readInteger(payload.totalLatencyMs, "result total latency", 0),
    finalProviderId,
    reason: readString(payload.reason, "result reason", MAX_REASON_LENGTH),
  };
}

function parseRetryPolicy(value: unknown): SimulationResult["retryPolicy"] {
  const policy = readRecord(value, "result retry policy");
  return {
    maxRetries: readInteger(policy.maxRetries, "result retry limit", 0),
    backoffMs: readInteger(policy.backoffMs, "result retry backoff", 0),
    jitterMs: readInteger(policy.jitterMs, "result retry jitter", 0),
    retryAmbiguousWithIdempotency: readBoolean(
      policy.retryAmbiguousWithIdempotency,
      "result idempotency-protected retry",
    ),
  };
}

function parseCircuitPolicy(value: unknown): SimulationResult["circuitPolicy"] {
  const policy = readRecord(value, "result circuit policy");
  return {
    enabled: readBoolean(policy.enabled, "result circuit breaker setting"),
    failureThreshold: readInteger(policy.failureThreshold, "result circuit failure threshold", 1),
    recoveryTimeoutMs: readInteger(policy.recoveryTimeoutMs, "result circuit recovery timeout", 0),
    successThreshold: readInteger(policy.successThreshold, "result circuit success threshold", 1),
  };
}

function parseCircuitReport(value: unknown, label: string): ProviderCircuitReport {
  const circuit = readRecord(value, label);
  return {
    providerId: readString(circuit.providerId, `${label} provider id`, MAX_ID_LENGTH),
    providerName: readString(circuit.providerName, `${label} provider name`, MAX_NAME_LENGTH),
    state: readEnum(circuit.state, `${label} state`, CIRCUIT_STATES),
    consecutiveFailures: readInteger(circuit.consecutiveFailures, `${label} failure count`, 0),
    consecutiveSuccesses: readInteger(circuit.consecutiveSuccesses, `${label} success count`, 0),
  };
}

function parseAttempt(value: unknown, label: string): AttemptHistoryEntry {
  const attempt = readRecord(value, label);
  return {
    attemptNumber: readInteger(attempt.attemptNumber, `${label} number`, 1),
    providerAttemptNumber: readInteger(
      attempt.providerAttemptNumber,
      `${label} provider number`,
      1,
    ),
    providerId: readString(attempt.providerId, `${label} provider id`, MAX_ID_LENGTH),
    providerName: readString(attempt.providerName, `${label} provider name`, MAX_NAME_LENGTH),
    priority: readInteger(attempt.priority, `${label} priority`, 1),
    outcome: readEnum(attempt.outcome, `${label} outcome`, ATTEMPT_OUTCOMES),
    failureCategory: readEnum(
      attempt.failureCategory,
      `${label} failure category`,
      FAILURE_CATEGORIES,
    ),
    deliveryState: readEnum(attempt.deliveryState, `${label} delivery state`, DELIVERY_STATES),
    message: readString(attempt.message, `${label} message`, MAX_REASON_LENGTH),
    decision: readEnum(attempt.decision, `${label} decision`, ATTEMPT_DECISIONS),
    decisionReason: readString(
      attempt.decisionReason,
      `${label} decision reason`,
      MAX_REASON_LENGTH,
    ),
    latencyMs: readNullableInteger(attempt.latencyMs, `${label} latency`, 0),
    retryDelayMs: readNullableInteger(attempt.retryDelayMs, `${label} retry delay`, 0),
    idempotencyProtected: readBoolean(
      attempt.idempotencyProtected,
      `${label} idempotency protection`,
    ),
    circuitState: readEnum(attempt.circuitState, `${label} circuit state`, CIRCUIT_STATES),
  };
}
