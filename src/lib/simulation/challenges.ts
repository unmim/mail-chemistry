// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The authored challenges of the Incident Room.
 *
 * A challenge is a scenario, a route, a seed, and the learning material around them. The catalog is
 * the single owner of the authored content, so the interface can never show two different versions
 * of the same challenge.
 *
 * Every challenge here pins the behavior of the providers it names, so a run is deterministic: the
 * same challenge always produces the same attempts and the same outcome. The pinned profiles are
 * the incident's starting conditions, not a rule of the engine.
 */

import type { Challenge } from "@/lib/simulation/challenge";
import {
  RELIABLE_PROVIDER,
  THROTTLING_PROVIDER,
  TIMEOUT_PROVIDER,
  UNREACHABLE_PROVIDER,
} from "@/lib/simulation/challenge-profiles";
import { validateChallenge } from "@/lib/simulation/challenge-rules";
import { MAX_RECOVERY_TIMEOUT_MS } from "@/lib/simulation/circuit-breaker";

/** The first challenge of the Incident Room: the primary provider is down. */
const primaryOutage = {
  id: "primary-outage",
  version: "1.0.0",
  title: "The primary provider is down",
  learningObjective:
    "A provider that fails before accepting the message never took responsibility for it, so the route may safely move to the next provider. A route that gives up instead loses the message.",
  premise:
    "A release announcement has to go out now. Your route sends it through Northstar Mail first, with Beacon Send and Cobalt Relay behind it. Run the route and find out whether the message gets out safely.",
  scenarioId: "provider-behavior",
  seed: 1,
  route: [
    { providerId: "northstar", enabled: true, priority: 1, behavior: UNREACHABLE_PROVIDER },
    { providerId: "beacon", enabled: true, priority: 2, behavior: RELIABLE_PROVIDER },
    { providerId: "cobalt", enabled: true, priority: 3, behavior: RELIABLE_PROVIDER },
  ],
  availableControls: ["provider-order", "provider-enablement"],
  simulationRules: [
    "The route only moves to the next provider after a definitive, non-delivering outcome.",
    "A provider that accepts the message, or leaves acceptance unknown, stops the route, because another attempt could deliver the message twice.",
  ],
  expectedOutcome: {
    status: "simulated-delivery-confirmed",
    attemptedProviderIds: ["northstar", "beacon"],
    attemptStates: ["rejected-before-acceptance", "delivery-confirmed"],
    finalProviderId: "beacon",
    explanation:
      "Northstar Mail was unreachable and never accepted the message, so Beacon Send could safely take it and confirm the simulated delivery. The route fell back after a definitive, non-delivering failure, which is the safe case.",
  },
  acceptableOutcomes: [
    {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["northstar", "cobalt"],
      attemptStates: ["rejected-before-acceptance", "delivery-confirmed"],
      finalProviderId: "cobalt",
      explanation:
        "Northstar Mail was unreachable and never accepted the message, so Cobalt Relay could safely take it and confirm the simulated delivery. The fallback was safe, but the route skipped Beacon Send — the first fallback was taken out of the route.",
    },
    {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["beacon"],
      attemptStates: ["delivery-confirmed"],
      finalProviderId: "beacon",
      explanation:
        "Beacon Send confirmed the simulated delivery on its own. The message got out safely, but the route never tried Northstar Mail, so the outage was routed around instead of handled.",
    },
    {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["cobalt"],
      attemptStates: ["delivery-confirmed"],
      finalProviderId: "cobalt",
      explanation:
        "Cobalt Relay confirmed the simulated delivery on its own. The message got out safely, but the route bypassed both Northstar Mail and Beacon Send, so nothing exercised the fallback.",
    },
  ],
  tradeOff:
    "Keeping Northstar Mail in the route lets the outage show itself and the route recover on its own. Taking it out also delivers the message, but it hides the outage — and a route that quietly stops using its primary never notices when the primary recovers.",
  score: { expectedPoints: 100, acceptablePoints: 50 },
  hints: [
    {
      title: "Look at the first attempt, not the last one",
      body: "The first attempt is the one that decides whether the route may move on. Read what Northstar Mail did before the route tried anybody else.",
    },
    {
      title: "A failure and an acceptance are not the same thing",
      body: "A provider that never accepted the message leaves the route free to try the next one. A provider that accepted the message — or might have — does not, because a second attempt could deliver the message twice.",
    },
  ],
} as const satisfies Challenge;

/** The second challenge of the Incident Room: the primary provider is throttling. */
const primaryThrottle = {
  id: "primary-throttle",
  version: "1.0.0",
  title: "The primary provider is throttling",
  learningObjective:
    "A provider that throttles a request refused it before accepting the message, so the route may safely move to the next provider. A throttle is a clear answer — unlike a timeout, it leaves no doubt about whether the message was taken.",
  premise:
    "A product announcement has to go out this afternoon. Northstar Mail is your primary provider, but it is throttling your traffic right now. Beacon Send and Cobalt Relay are behind it in the route. Find out how the route should handle the throttle.",
  scenarioId: "provider-behavior",
  seed: 1,
  route: [
    { providerId: "northstar", enabled: true, priority: 1, behavior: THROTTLING_PROVIDER },
    { providerId: "beacon", enabled: true, priority: 2, behavior: RELIABLE_PROVIDER },
    { providerId: "cobalt", enabled: true, priority: 3, behavior: RELIABLE_PROVIDER },
  ],
  availableControls: ["provider-order", "provider-enablement", "retry-policy"],
  simulationRules: [
    "The route only moves to the next provider after a definitive, non-delivering outcome.",
    "A provider that throttles a request refused it before accepting the message, so the route may safely move on.",
    "A circuit breaker opens after two consecutive failures, so the route stops asking a provider that keeps refusing. Its cool-down outlasts the whole retry schedule, so the retry cannot get through inside the same run.",
  ],
  expectedOutcome: {
    status: "simulated-delivery-confirmed",
    attemptedProviderIds: ["northstar", "beacon"],
    attemptStates: ["rejected-before-acceptance", "delivery-confirmed"],
    finalProviderId: "beacon",
    explanation:
      "Northstar Mail throttled the request before accepting the message, so the route moved straight to Beacon Send, which confirmed the simulated delivery. A throttle is a refusal, so the failover was safe and no attempt was wasted.",
  },
  acceptableOutcomes: [
    {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["northstar", "northstar", "beacon"],
      attemptStates: [
        "rejected-before-acceptance",
        "rejected-before-acceptance",
        "delivery-confirmed",
      ],
      finalProviderId: "beacon",
      explanation:
        "The route retried Northstar Mail and the provider throttled the retry as well, because it was still inside its rate-limit window. The message still got out safely, but the second attempt bought nothing: it cost a round trip and delayed the handoff.",
    },
    {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["beacon"],
      attemptStates: ["delivery-confirmed"],
      finalProviderId: "beacon",
      explanation:
        "Beacon Send confirmed the simulated delivery on its own. The message got out safely, but the route never tried Northstar Mail, so the throttle was routed around instead of handled.",
    },
    {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["northstar", "cobalt"],
      attemptStates: ["rejected-before-acceptance", "delivery-confirmed"],
      finalProviderId: "cobalt",
      explanation:
        "Northstar Mail throttled the request before accepting the message, so Cobalt Relay could safely take it and confirm the simulated delivery. The fallback was safe, but the route skipped Beacon Send — the first fallback was taken out of the route.",
    },
    {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["northstar", "northstar", "cobalt"],
      attemptStates: [
        "rejected-before-acceptance",
        "rejected-before-acceptance",
        "delivery-confirmed",
      ],
      finalProviderId: "cobalt",
      explanation:
        "The route retried the throttling provider, was throttled again, and then fell back to Cobalt Relay, which confirmed the simulated delivery. The run was safe, but it spent a wasted attempt and left Beacon Send out of the route.",
    },
    {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["cobalt"],
      attemptStates: ["delivery-confirmed"],
      finalProviderId: "cobalt",
      explanation:
        "Cobalt Relay confirmed the simulated delivery on its own. The message got out safely, but the route bypassed both Northstar Mail and Beacon Send, so nothing exercised the throttle.",
    },
  ],
  tradeOff:
    "The trade-off is between handling the throttle and routing around it. Handling it means paying for a retry that will be refused, or leaning on the circuit breaker to stop a provider that keeps refusing. Routing around it reaches a working provider sooner, but the route stops exercising its primary, so it never notices when the throttle lifts.",
  score: { expectedPoints: 100, acceptablePoints: 50 },
  hints: [
    {
      title: "Read the failure category, not only the outcome",
      body: "Northstar Mail did not go down. It answered, and it said no. The failure category says which kind of no it was.",
    },
    {
      title: "A throttle and a timeout are not the same",
      body: "A timeout leaves acceptance unknown, so the route has to stop. A throttle is a refusal before acceptance, so the route may move on.",
    },
  ],
  retryPolicy: {
    maxRetries: 0,
    backoffMs: 0,
    jitterMs: 0,
    retryAmbiguousWithIdempotency: false,
  },
  // The cool-down is deliberately the longest the engine allows. The retry control can schedule a
  // delay of at most twice the maximum backoff, so the open circuit can never be probed inside the
  // same run: the retries this challenge offers stay bounded by the failure threshold, and every
  // run it can produce is one of the outcomes it describes.
  circuitBreakerPolicy: {
    enabled: true,
    failureThreshold: 2,
    recoveryTimeoutMs: MAX_RECOVERY_TIMEOUT_MS,
    successThreshold: 1,
  },
} as const satisfies Challenge;

/**
 * The third challenge of the Incident Room: the primary provider times out.
 *
 * A timeout is not a refusal. The provider may already have accepted the message, so the route has
 * to stop: failing over here could deliver the same message twice. The challenge lets the learner
 * change the route, so they can see that routing around the ambiguous provider avoids the risk but
 * gives up on the primary instead of handling it.
 */
const primaryTimeout = {
  id: "primary-timeout",
  version: "1.0.0",
  title: "The primary provider times out",
  learningObjective:
    "An ambiguous result is not a failure. A provider that times out may already have accepted the message, so the route must stop: failing over here could deliver the same message twice. The safe handling of an unknown outcome is to stop and reconcile, never to send again.",
  premise:
    "A launch announcement is due at noon. Your route starts with Northstar Mail, with Beacon Send and Cobalt Relay behind it. Run the route and read what the first provider actually returned — then decide whether the route should have moved on.",
  scenarioId: "provider-behavior",
  seed: 1,
  route: [
    { providerId: "northstar", enabled: true, priority: 1, behavior: TIMEOUT_PROVIDER },
    { providerId: "beacon", enabled: true, priority: 2, behavior: RELIABLE_PROVIDER },
    { providerId: "cobalt", enabled: true, priority: 3, behavior: RELIABLE_PROVIDER },
  ],
  availableControls: ["provider-order", "provider-enablement"],
  simulationRules: [
    "The route only moves to the next provider after a definitive, non-delivering outcome.",
    "A timeout leaves acceptance unknown: the provider may have accepted the message, so the route stops instead of failing over.",
    "Even a retry is no way around an unknown result unless the provider supports idempotency keys and the policy explicitly allows it. Without both, another attempt could deliver the message twice.",
  ],
  expectedOutcome: {
    status: "simulated-ambiguous",
    attemptedProviderIds: ["northstar"],
    attemptStates: ["unknown"],
    finalProviderId: "northstar",
    explanation:
      "Northstar Mail timed out, so the simulation cannot tell whether the message was accepted. The route stopped and left the duplicate risk unresolved, because failing over to Beacon Send or Cobalt Relay could deliver the message a second time. Stopping is the safe handling of an unknown outcome, not a failure of the route.",
  },
  acceptableOutcomes: [
    {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["beacon"],
      attemptStates: ["delivery-confirmed"],
      finalProviderId: "beacon",
      explanation:
        "Beacon Send confirmed the simulated delivery on its own. The message got out safely, but the route never asked Northstar Mail, so the ambiguity was avoided rather than handled: the route cannot tell whether Northstar Mail would have accepted the message or timed out.",
    },
    {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["cobalt"],
      attemptStates: ["delivery-confirmed"],
      finalProviderId: "cobalt",
      explanation:
        "Cobalt Relay confirmed the simulated delivery on its own. The message got out safely, but the route bypassed both Northstar Mail and Beacon Send, so it avoided the ambiguous primary instead of handling the duplicate risk it creates.",
    },
  ],
  tradeOff:
    "Routing around the timeout produces a confirmed delivery, but it hides whether Northstar Mail accepted the message — the same message may still arrive from it later. Stopping keeps the route honest: the outcome stays unknown until someone asks the provider what happened. A duplicate is usually worse than an unresolved send, because the sender can reconcile an unknown result but cannot unsend a duplicate.",
  score: { expectedPoints: 100, acceptablePoints: 50 },
  hints: [
    {
      title: "An unknown result is not a failure",
      body: "Northstar Mail did not say no. It did not answer in time. The engine cannot tell whether the message was accepted, and that is a different state from a rejection.",
    },
    {
      title: "The second attempt is the dangerous one",
      body: "After an unknown result, failing over could deliver the message twice. That is why the route stops instead of choosing another provider.",
    },
    {
      title: "What you can still change",
      body: "You can change the order or disable a provider before the run. Moving Northstar Mail out of the route avoids the ambiguity — and the trade-off explains what that costs.",
    },
  ],
} as const satisfies Challenge;

export const INCIDENT_CHALLENGES = [
  primaryOutage,
  primaryThrottle,
  primaryTimeout,
] as const satisfies readonly Challenge[];

/** The challenge the Incident Room opens with. */
export const DEFAULT_INCIDENT_CHALLENGE_ID = INCIDENT_CHALLENGES[0].id;

export function getIncidentChallenge(id: string): Challenge | undefined {
  return INCIDENT_CHALLENGES.find((challenge) => challenge.id === id);
}

export function isIncidentChallengeId(id: string): boolean {
  return INCIDENT_CHALLENGES.some((challenge) => challenge.id === id);
}

/**
 * Checks every authored challenge against the authoring rules.
 *
 * The function returns every problem it finds across the whole catalog, so a broken challenge is
 * caught before a learner meets it. An empty list means the catalog is well formed.
 */
export function validateIncidentChallenges(): string[] {
  return INCIDENT_CHALLENGES.flatMap((challenge) =>
    validateChallenge(challenge).map((issue) => `${challenge.id}: ${issue}`),
  );
}
