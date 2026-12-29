// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The single owner of the simulation event record shapes.
 *
 * The engine emits events through these factories so that every recorded event has the same
 * structure, and so that a run can be replayed from its event list alone.
 */

import type {
  AttemptCompletedEvent,
  AttemptStartedEvent,
  FailoverDecisionEvent,
  ProviderCircuitChangedEvent,
  ProviderRetryScheduledEvent,
  ProviderSkippedEvent,
  SimulationCompletedEvent,
  SimulationStartedEvent,
} from "@/lib/simulation/types";

export function createSimulationStartedEvent(
  event: Omit<SimulationStartedEvent, "type">,
): SimulationStartedEvent {
  return { ...event, type: "simulation-started" };
}

export function createProviderSkippedEvent(
  event: Omit<ProviderSkippedEvent, "type">,
): ProviderSkippedEvent {
  return { ...event, type: "provider-skipped" };
}

export function createAttemptStartedEvent(
  event: Omit<AttemptStartedEvent, "type">,
): AttemptStartedEvent {
  return { ...event, type: "attempt-started" };
}

export function createAttemptCompletedEvent(
  event: Omit<AttemptCompletedEvent, "type">,
): AttemptCompletedEvent {
  return { ...event, type: "attempt-completed" };
}

export function createFailoverDecisionEvent(
  event: Omit<FailoverDecisionEvent, "type">,
): FailoverDecisionEvent {
  return { ...event, type: "failover-decision" };
}

export function createProviderRetryScheduledEvent(
  event: Omit<ProviderRetryScheduledEvent, "type">,
): ProviderRetryScheduledEvent {
  return { ...event, type: "provider-retry-scheduled" };
}

export function createProviderCircuitChangedEvent(
  event: Omit<ProviderCircuitChangedEvent, "type">,
): ProviderCircuitChangedEvent {
  return { ...event, type: "provider-circuit-changed" };
}

export function createSimulationCompletedEvent(
  event: Omit<SimulationCompletedEvent, "type">,
): SimulationCompletedEvent {
  return { ...event, type: "simulation-completed" };
}
