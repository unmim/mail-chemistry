// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import type { AttemptOutcome, DeliveryState, SimulationStatus } from "@/lib/simulation/types";

/**
 * Maps a provider attempt result to the point the simulated message reached in the lifecycle.
 *
 * `unavailable` shares the `rejected-before-acceptance` state because the provider never took
 * responsibility for the message, but it stays a distinct attempt outcome so the UI can tell an
 * unreachable provider apart from one that actively rejected the message.
 */
const DELIVERY_STATE_BY_OUTCOME: Record<AttemptOutcome, DeliveryState> = {
  rejected: "rejected-before-acceptance",
  unavailable: "rejected-before-acceptance",
  accepted: "provider-accepted",
  delivered: "delivery-confirmed",
  "delivery-failed": "delivery-failed",
  timeout: "unknown",
  ambiguous: "unknown",
};

/** Maps a lifecycle state to the terminal simulation status it produces. */
const TERMINAL_STATUS_BY_STATE: Record<DeliveryState, SimulationStatus> = {
  "rejected-before-acceptance": "simulated-failure",
  "provider-accepted": "simulated-provider-accepted",
  "delivery-confirmed": "simulated-delivery-confirmed",
  "delivery-failed": "simulated-delivery-failed",
  unknown: "simulated-ambiguous",
};

export function getDeliveryState(outcome: AttemptOutcome): DeliveryState {
  return DELIVERY_STATE_BY_OUTCOME[outcome];
}

/**
 * Failover is safe only when the provider definitively did not take responsibility for the message.
 *
 * Every other state either follows acceptance or leaves acceptance unknown, so another attempt
 * could deliver a duplicate. This predicate is the single place that decision is made.
 */
export function isFailoverSafe(deliveryState: DeliveryState): boolean {
  return deliveryState === "rejected-before-acceptance";
}

export function getTerminalStatus(deliveryState: DeliveryState): SimulationStatus {
  return TERMINAL_STATUS_BY_STATE[deliveryState];
}

/**
 * Whether a terminal status means the message was definitively lost.
 *
 * A run that lost the message is still a safe run — the route stopped, nothing was duplicated — but
 * nothing was delivered either. Points reward the outcome a learner should aim for, so a score may
 * only be awarded for a confirmed delivery, an honest acceptance, or a stop on an unknown result.
 */
export function isLostStatus(status: SimulationStatus): boolean {
  return (
    status === "simulated-failure" ||
    status === "simulated-delivery-failed" ||
    status === "no-eligible-providers"
  );
}
