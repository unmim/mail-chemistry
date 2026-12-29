// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import type { SimulationScenario } from "@/lib/simulation/types";

export const SIMULATION_SCENARIOS = [
  {
    id: "primary-success",
    name: "First provider confirms delivery",
    description: "The highest-priority enabled provider accepts the message and confirms delivery.",
    version: "1.0.0",
    outcomes: [
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
    ],
  },
  {
    id: "primary-accepted",
    name: "First provider accepts, delivery unconfirmed",
    description:
      "The provider accepts the message but never confirms delivery. Acceptance alone is not a confirmed delivery.",
    version: "1.0.0",
    outcomes: [
      {
        outcome: "accepted",
        failureCategory: "none",
        message: "Simulated provider accepted the message; delivery was not confirmed.",
      },
      {
        outcome: "accepted",
        failureCategory: "none",
        message: "Simulated provider accepted the message; delivery was not confirmed.",
      },
      {
        outcome: "accepted",
        failureCategory: "none",
        message: "Simulated provider accepted the message; delivery was not confirmed.",
      },
    ],
  },
  {
    id: "fallback-success",
    name: "First provider rejects, second confirms delivery",
    description:
      "A definitive rejection before acceptance makes it safe to attempt the next provider.",
    version: "1.0.0",
    outcomes: [
      {
        outcome: "rejected",
        failureCategory: "network",
        message: "Simulated network failure before acceptance.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
    ],
  },
  {
    id: "fallback-accepted",
    name: "First provider rejects, second accepts without confirming",
    description:
      "A safe fallback reaches a provider that accepts the message, but delivery is still unconfirmed.",
    version: "1.0.0",
    outcomes: [
      {
        outcome: "rejected",
        failureCategory: "rate-limit",
        message: "Simulated provider rate limit rejected the request.",
      },
      {
        outcome: "accepted",
        failureCategory: "none",
        message: "Simulated provider accepted the message; delivery was not confirmed.",
      },
      {
        outcome: "accepted",
        failureCategory: "none",
        message: "Simulated provider accepted the message; delivery was not confirmed.",
      },
    ],
  },
  {
    id: "all-fail",
    name: "Every provider rejects before acceptance",
    description: "Each eligible provider definitively rejects the request before accepting it.",
    version: "1.0.0",
    outcomes: [
      {
        outcome: "rejected",
        failureCategory: "network",
        message: "Simulated network failure before acceptance.",
      },
      {
        outcome: "rejected",
        failureCategory: "rate-limit",
        message: "Simulated provider rate limit rejected the request.",
      },
      {
        outcome: "rejected",
        failureCategory: "provider-error",
        message: "Simulated provider error rejected the request.",
      },
    ],
  },
  {
    id: "primary-unavailable",
    name: "First provider is unavailable",
    description: "An unavailable provider did not accept the message, so fallback remains safe.",
    version: "1.0.0",
    outcomes: [
      {
        outcome: "unavailable",
        failureCategory: "unavailable",
        message: "Simulated provider is unavailable and did not accept the message.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
    ],
  },
  {
    id: "primary-timeout",
    name: "First provider times out",
    description: "A timeout leaves acceptance unknown, so the engine stops without fallback.",
    version: "1.0.0",
    outcomes: [
      {
        outcome: "timeout",
        failureCategory: "timeout",
        message: "Simulated request timed out before acceptance was known.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
    ],
  },
  {
    id: "primary-ambiguous",
    name: "First provider returns an ambiguous result",
    description: "An unknown acceptance state stops the route to avoid a duplicate delivery.",
    version: "1.0.0",
    outcomes: [
      {
        outcome: "ambiguous",
        failureCategory: "unknown",
        message: "Simulated provider response left acceptance unknown.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
    ],
  },
  {
    id: "primary-delivery-failed",
    name: "First provider accepts, then delivery fails",
    description:
      "The provider accepted the message before delivery failed, so a second attempt could duplicate it.",
    version: "1.0.0",
    outcomes: [
      {
        outcome: "delivery-failed",
        failureCategory: "delivery-failure",
        message: "Simulated provider accepted the message, then the delivery failed.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
    ],
  },
  {
    id: "primary-flaky",
    name: "Primary provider is intermittently unavailable",
    description:
      "The primary provider usually rejects the request but sometimes times out. The run seed decides which behavior occurs, and the same seed always reproduces the same result.",
    version: "1.0.0",
    outcomes: [
      {
        outcome: "rejected",
        failureCategory: "network",
        message: "Simulated network failure before acceptance.",
        weight: 3,
        alternatives: [
          {
            outcome: "timeout",
            failureCategory: "timeout",
            message: "Simulated request timed out before acceptance was known.",
            weight: 1,
          },
        ],
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
    ],
  },
  {
    id: "provider-behavior",
    name: "Provider behavior decides every outcome",
    description:
      "Each provider's behavior profile decides the outcome: how reachable it is, how often it confirms the delivery, which failure it produces, and how long it takes to answer. The seed decides the run, and the same seed always reproduces it.",
    version: "1.0.0",
    outcomes: [
      { resolve: "provider-behavior" },
      { resolve: "provider-behavior" },
      { resolve: "provider-behavior" },
    ],
  },
  {
    id: "provider-behavior-fallback",
    name: "Primary behavior decides whether fallback happens",
    description:
      "The primary provider resolves from its behavior profile while the fallback providers are pinned. A definitive failure before acceptance falls back safely, and a timeout or ambiguous acceptance stops the route.",
    version: "1.0.0",
    outcomes: [
      { resolve: "provider-behavior" },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
      {
        outcome: "delivered",
        failureCategory: "none",
        message: "Simulated delivery was confirmed.",
      },
    ],
  },
] as const satisfies readonly SimulationScenario[];

export const DEFAULT_SCENARIO_ID = SIMULATION_SCENARIOS[0].id;

export function isSimulationScenarioId(
  value: string,
): value is (typeof SIMULATION_SCENARIOS)[number]["id"] {
  return SIMULATION_SCENARIOS.some((scenario) => scenario.id === value);
}

export function getSimulationScenario(id: string): SimulationScenario | undefined {
  return SIMULATION_SCENARIOS.find((scenario) => scenario.id === id);
}
