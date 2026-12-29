// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The reader for the recorded events of a run.
 *
 * The event list is the ordered record of a run, so a reader has to accept every event the engine
 * can emit and nothing else. Each event type is checked field by field, and an unknown type is an
 * explicit error rather than a silently ignored record.
 */

import {
  readBoolean,
  readEnum,
  readInteger,
  readNullableInteger,
  readNullableUnitInterval,
  readRecord,
  readString,
  SimulationDocumentError,
} from "@/lib/simulation/document";
import { OUTCOME_SOURCES } from "@/lib/simulation/steps";
import {
  ATTEMPT_DECISIONS,
  ATTEMPT_OUTCOMES,
  CIRCUIT_STATES,
  DELIVERY_STATES,
  FAILURE_CATEGORIES,
  FAILOVER_POLICIES,
  SIMULATION_STATUSES,
  type SimulationEvent,
} from "@/lib/simulation/types";

const MAX_ID_LENGTH = 100;
const MAX_NAME_LENGTH = 200;
const MAX_REASON_LENGTH = 4_000;

/** Reads one recorded event of a run. */
export function parseEvent(value: unknown, label: string): SimulationEvent {
  const event = readRecord(value, label);
  const type = readString(event.type, `${label} type`, 100);
  const sequence = readInteger(event.sequence, `${label} sequence`, 1);

  switch (type) {
    case "simulation-started":
      return {
        type,
        sequence,
        seed: readInteger(event.seed, `${label} seed`, 0),
        engineVersion: readString(event.engineVersion, `${label} engine version`, MAX_ID_LENGTH),
        scenarioId: readString(event.scenarioId, `${label} scenario id`, MAX_ID_LENGTH),
        scenarioVersion: readString(
          event.scenarioVersion,
          `${label} scenario version`,
          MAX_ID_LENGTH,
        ),
        policy: readEnum(event.policy, `${label} policy`, FAILOVER_POLICIES),
        eligibleProviderCount: readInteger(
          event.eligibleProviderCount,
          `${label} eligible provider count`,
          0,
        ),
      };
    case "provider-skipped":
      return {
        type,
        sequence,
        providerId: readString(event.providerId, `${label} provider id`, MAX_ID_LENGTH),
        providerName: readString(event.providerName, `${label} provider name`, MAX_NAME_LENGTH),
        priority: readInteger(event.priority, `${label} priority`, 1),
        reason: readEnum(event.reason, `${label} reason`, ["disabled"] as const),
      };
    case "attempt-started":
      return {
        type,
        sequence,
        attemptNumber: readInteger(event.attemptNumber, `${label} attempt number`, 1),
        providerAttemptNumber: readInteger(
          event.providerAttemptNumber,
          `${label} provider attempt number`,
          1,
        ),
        providerId: readString(event.providerId, `${label} provider id`, MAX_ID_LENGTH),
        providerName: readString(event.providerName, `${label} provider name`, MAX_NAME_LENGTH),
        priority: readInteger(event.priority, `${label} priority`, 1),
        circuitState: readEnum(event.circuitState, `${label} circuit state`, CIRCUIT_STATES),
      };
    case "attempt-completed":
      return {
        type,
        sequence,
        attemptNumber: readInteger(event.attemptNumber, `${label} attempt number`, 1),
        providerId: readString(event.providerId, `${label} provider id`, MAX_ID_LENGTH),
        outcome: readEnum(event.outcome, `${label} outcome`, ATTEMPT_OUTCOMES),
        failureCategory: readEnum(
          event.failureCategory,
          `${label} failure category`,
          FAILURE_CATEGORIES,
        ),
        deliveryState: readEnum(event.deliveryState, `${label} delivery state`, DELIVERY_STATES),
        outcomeSource: readEnum(event.outcomeSource, `${label} outcome source`, OUTCOME_SOURCES),
        randomDraw: readNullableUnitInterval(event.randomDraw, `${label} random draw`),
        latencyMs: readNullableInteger(event.latencyMs, `${label} latency`, 0),
      };
    case "failover-decision":
      return {
        type,
        sequence,
        attemptNumber: readInteger(event.attemptNumber, `${label} attempt number`, 1),
        providerId: readString(event.providerId, `${label} provider id`, MAX_ID_LENGTH),
        decision: readEnum(event.decision, `${label} decision`, ATTEMPT_DECISIONS),
        reason: readString(event.reason, `${label} reason`, MAX_REASON_LENGTH),
      };
    case "provider-retry-scheduled":
      return {
        type,
        sequence,
        attemptNumber: readInteger(event.attemptNumber, `${label} attempt number`, 1),
        providerId: readString(event.providerId, `${label} provider id`, MAX_ID_LENGTH),
        providerName: readString(event.providerName, `${label} provider name`, MAX_NAME_LENGTH),
        providerAttemptNumber: readInteger(
          event.providerAttemptNumber,
          `${label} provider attempt number`,
          1,
        ),
        delayMs: readInteger(event.delayMs, `${label} delay`, 0),
        idempotencyProtected: readBoolean(
          event.idempotencyProtected,
          `${label} idempotency protection`,
        ),
        reason: readString(event.reason, `${label} reason`, MAX_REASON_LENGTH),
      };
    case "provider-circuit-changed":
      return {
        type,
        sequence,
        providerId: readString(event.providerId, `${label} provider id`, MAX_ID_LENGTH),
        providerName: readString(event.providerName, `${label} provider name`, MAX_NAME_LENGTH),
        from: readEnum(event.from, `${label} previous state`, CIRCUIT_STATES),
        to: readEnum(event.to, `${label} next state`, CIRCUIT_STATES),
        consecutiveFailures: readInteger(event.consecutiveFailures, `${label} failure count`, 0),
        reason: readString(event.reason, `${label} reason`, MAX_REASON_LENGTH),
      };
    case "simulation-completed":
      return {
        type,
        sequence,
        status: readEnum(event.status, `${label} status`, SIMULATION_STATUSES),
        finalProviderId:
          event.finalProviderId === null
            ? null
            : readString(event.finalProviderId, `${label} final provider id`, MAX_ID_LENGTH),
        reason: readString(event.reason, `${label} reason`, MAX_REASON_LENGTH),
      };
    default:
      throw new SimulationDocumentError(`The ${label} has the unknown event type "${type}".`);
  }
}
