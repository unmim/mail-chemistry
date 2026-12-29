// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The view models of the route map and of the message-flow timeline.
 *
 * The functions read the engine's result and turn it into the small, explicit shapes the
 * components render. They never re-derive a decision: the engine already decided the delivery
 * state, the failover decision, and the circuit state, so the view models only name them.
 */

import type {
  AttemptHistoryEntry,
  CircuitState,
  DeliveryState,
  ProviderConfig,
  SimulationEvent,
  SimulationResult,
} from "@/lib/simulation/types";
import {
  CIRCUIT_STATE_LABELS,
  DECISION_LABELS,
  FAILURE_CATEGORY_LABELS,
  OUTCOME_LABELS,
  STATUS_LABELS,
} from "@/features/playground/run-labels";

/** How a provider ended the run, from the interface's point of view. */
export type ProviderHealth =
  | "not-run"
  | "skipped"
  | "not-reached"
  | "failed"
  | "accepted"
  | "delivered"
  | "delivery-failed"
  | "unknown";

/** The color family of a map node or of a timeline entry. The text always carries the meaning. */
export type RunTone = "neutral" | "success" | "info" | "warning" | "danger";

export interface ProviderMapEntry {
  providerId: string;
  providerName: string;
  priority: number;
  enabled: boolean;
  health: ProviderHealth;
  statusLabel: string;
  detail: string;
  tone: RunTone;
  circuitLabel: string | null;
  attemptCount: number;
}

export interface TimelineEntry {
  sequence: number;
  label: string;
  title: string;
  detail: string;
  tone: RunTone;
}

const HEALTH_LABELS: Record<ProviderHealth, string> = {
  "not-run": "Not run yet",
  skipped: "Skipped (disabled)",
  "not-reached": "Not reached",
  failed: "Simulated failure",
  accepted: "Simulated provider accepted",
  delivered: "Simulated delivery confirmed",
  "delivery-failed": "Simulated delivery failed",
  unknown: "Simulated ambiguous outcome",
};

const HEALTH_DETAILS: Record<ProviderHealth, string> = {
  "not-run": "Run the simulation to see how this provider behaves.",
  skipped: "The provider is disabled, so the route skipped it without an attempt.",
  "not-reached": "The route stopped before this provider was attempted.",
  failed: "The provider definitively failed before simulated acceptance.",
  accepted: "The provider accepted the message, but no simulated delivery was confirmed.",
  delivered: "The simulated delivery was confirmed, so the route stopped here.",
  "delivery-failed": "The provider accepted the message, then the simulated delivery failed.",
  unknown: "Acceptance is unknown, so the route stopped to avoid a duplicate delivery.",
};

const HEALTH_TONES: Record<ProviderHealth, RunTone> = {
  "not-run": "neutral",
  skipped: "neutral",
  "not-reached": "neutral",
  failed: "danger",
  accepted: "info",
  delivered: "success",
  "delivery-failed": "danger",
  unknown: "warning",
};

const DELIVERY_STATE_HEALTH: Record<DeliveryState, ProviderHealth> = {
  "rejected-before-acceptance": "failed",
  "provider-accepted": "accepted",
  "delivery-confirmed": "delivered",
  "delivery-failed": "delivery-failed",
  unknown: "unknown",
};

const STATUS_TONES: Record<SimulationResult["status"], RunTone> = {
  "simulated-delivery-confirmed": "success",
  "simulated-provider-accepted": "info",
  "simulated-delivery-failed": "danger",
  "simulated-failure": "danger",
  "simulated-ambiguous": "warning",
  "no-eligible-providers": "danger",
};

/**
 * Builds the route map: every configured provider, in priority order, with what the run did.
 *
 * The map always shows the whole configured route, so a provider the route never reached is still
 * visible.
 */
export function buildProviderMap(
  providers: readonly ProviderConfig[],
  result: SimulationResult | null,
): ProviderMapEntry[] {
  const ordered = [...providers].sort((left, right) => left.priority - right.priority);
  const attempts = groupAttemptsByProvider(result);
  const circuits = new Map(
    (result?.circuits ?? []).map((circuit) => [circuit.providerId, circuit]),
  );

  return ordered.map((provider) => {
    const providerAttempts = attempts.get(provider.id) ?? [];
    const lastAttempt = providerAttempts.at(-1);
    const health = resolveHealth(provider.enabled, lastAttempt, result !== null);
    const circuitState = circuits.get(provider.id)?.state ?? null;

    return {
      providerId: provider.id,
      providerName: provider.name,
      priority: provider.priority,
      enabled: provider.enabled,
      health,
      statusLabel: HEALTH_LABELS[health],
      detail: HEALTH_DETAILS[health],
      tone: HEALTH_TONES[health],
      circuitLabel: circuitState === null ? null : `Circuit ${CIRCUIT_STATE_LABELS[circuitState]}.`,
      attemptCount: providerAttempts.length,
    };
  });
}

function resolveHealth(
  enabled: boolean,
  lastAttempt: AttemptHistoryEntry | undefined,
  hasResult: boolean,
): ProviderHealth {
  if (!enabled) {
    return "skipped";
  }
  if (!hasResult) {
    return "not-run";
  }
  if (!lastAttempt) {
    return "not-reached";
  }
  return DELIVERY_STATE_HEALTH[lastAttempt.deliveryState];
}

function groupAttemptsByProvider(
  result: SimulationResult | null,
): Map<string, AttemptHistoryEntry[]> {
  const grouped = new Map<string, AttemptHistoryEntry[]>();
  for (const attempt of result?.attempts ?? []) {
    const existing = grouped.get(attempt.providerId);
    if (existing) {
      existing.push(attempt);
    } else {
      grouped.set(attempt.providerId, [attempt]);
    }
  }
  return grouped;
}

/**
 * Builds the message-flow timeline: the ordered record of the run, one entry per event.
 *
 * The engine's event list is the single source of the order, so the timeline cannot show a step
 * the engine did not take.
 */
export function buildTimeline(result: SimulationResult | null): TimelineEntry[] {
  if (!result) {
    return [];
  }

  const providerNames = new Map(
    result.attempts.map((attempt) => [attempt.attemptNumber, attempt.providerName]),
  );

  return result.events.map((event) => toTimelineEntry(event, providerNames));
}

function toTimelineEntry(
  event: SimulationEvent,
  providerNames: ReadonlyMap<number, string>,
): TimelineEntry {
  switch (event.type) {
    case "simulation-started":
      return {
        sequence: event.sequence,
        label: "Run started",
        title: `Seed ${event.seed}`,
        detail: `Scenario ${event.scenarioId} v${event.scenarioVersion} · ${event.eligibleProviderCount} eligible simulated provider(s) · engine ${event.engineVersion}`,
        tone: "neutral",
      };
    case "provider-skipped":
      return {
        sequence: event.sequence,
        label: "Skipped",
        title: event.providerName,
        detail: "The provider was disabled, so it was not attempted.",
        tone: "neutral",
      };
    case "attempt-started":
      return {
        sequence: event.sequence,
        label: "Attempt",
        title: event.providerName,
        detail: `Provider attempt ${event.providerAttemptNumber} · circuit ${CIRCUIT_STATE_LABELS[event.circuitState].toLowerCase()}`,
        tone: "neutral",
      };
    case "attempt-completed":
      return {
        sequence: event.sequence,
        label: "Result",
        title: OUTCOME_LABELS[event.outcome],
        detail: `${providerNames.get(event.attemptNumber) ?? event.providerId} · ${FAILURE_CATEGORY_LABELS[event.failureCategory]} · ${describeLatency(event.latencyMs)}`,
        tone: deliveryStateTone(event.deliveryState),
      };
    case "failover-decision":
      return {
        sequence: event.sequence,
        label: "Decision",
        title: DECISION_LABELS[event.decision],
        detail: event.reason,
        tone: event.decision === "stop" ? "warning" : "neutral",
      };
    case "provider-retry-scheduled":
      return {
        sequence: event.sequence,
        label: "Retry",
        title: event.providerName,
        detail: `Provider attempt ${event.providerAttemptNumber} after a ${event.delayMs} ms simulated backoff${event.idempotencyProtected ? " · protected by an idempotency key" : ""}`,
        tone: "neutral",
      };
    case "provider-circuit-changed":
      return {
        sequence: event.sequence,
        label: "Circuit",
        title: `${event.providerName}: ${CIRCUIT_STATE_LABELS[event.from]} → ${CIRCUIT_STATE_LABELS[event.to]}`,
        detail: event.reason,
        tone: circuitTone(event.to),
      };
    case "simulation-completed":
      return {
        sequence: event.sequence,
        label: "Run finished",
        title: STATUS_LABELS[event.status],
        detail: event.reason,
        tone: STATUS_TONES[event.status],
      };
  }
}

function deliveryStateTone(state: DeliveryState): RunTone {
  return HEALTH_TONES[DELIVERY_STATE_HEALTH[state]];
}

function circuitTone(state: CircuitState): RunTone {
  if (state === "open") {
    return "danger";
  }
  if (state === "half-open") {
    return "warning";
  }
  return "success";
}

function describeLatency(latencyMs: number | null): string {
  if (latencyMs === null) {
    return "no simulated response time";
  }
  return `${latencyMs} ms simulated response time`;
}
