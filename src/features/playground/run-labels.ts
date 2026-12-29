// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The wording of a simulated run.
 *
 * Every label that could be read as a real delivery outcome says "simulated", so the interface can
 * never present a playground result as a real provider delivery. The wording lives in one module so
 * the result panel, the route map, and the message-flow timeline always speak the same language.
 */

import type {
  AttemptDecision,
  AttemptOutcome,
  CircuitState,
  DeliveryState,
  FailureCategory,
  SimulationResult,
} from "@/lib/simulation/types";

export const STATUS_LABELS: Record<SimulationResult["status"], string> = {
  "simulated-delivery-confirmed": "Simulated delivery confirmed",
  "simulated-provider-accepted": "Simulated provider accepted",
  "simulated-delivery-failed": "Simulated delivery failed",
  "simulated-failure": "Simulated failure",
  "simulated-ambiguous": "Simulated ambiguous outcome",
  "no-eligible-providers": "No eligible simulated provider",
};

export const OUTCOME_LABELS: Record<AttemptOutcome, string> = {
  rejected: "Simulated rejection",
  unavailable: "Simulated unavailable",
  accepted: "Simulated acceptance",
  delivered: "Simulated delivery confirmed",
  "delivery-failed": "Simulated delivery failure",
  timeout: "Simulated timeout",
  ambiguous: "Simulated ambiguous result",
};

export const DELIVERY_STATE_LABELS: Record<DeliveryState, string> = {
  "rejected-before-acceptance": "Rejected before acceptance",
  "provider-accepted": "Provider accepted",
  "delivery-confirmed": "Delivery confirmed",
  "delivery-failed": "Delivery failed",
  unknown: "Outcome unknown",
};

export const FAILURE_CATEGORY_LABELS: Record<FailureCategory, string> = {
  none: "No failure",
  network: "Network error",
  "rate-limit": "Rate limited",
  "provider-error": "Provider error",
  unavailable: "Provider unreachable",
  "delivery-failure": "Delivery failed after acceptance",
  "quota-exhausted": "Quota exhausted",
  "accepted-unconfirmed": "Accepted without confirmation",
  timeout: "Timed out",
  unknown: "Unknown result",
};

export const CIRCUIT_STATE_LABELS: Record<CircuitState, string> = {
  closed: "Closed",
  open: "Open",
  "half-open": "Half-open (probe)",
};

export const DECISION_LABELS: Record<AttemptDecision, string> = {
  stop: "The route stopped",
  continue: "The route continued",
  retry: "The provider was retried",
};
