// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The educator guides: discussion prompts for the authored challenges.
 *
 * An educator guide is static reference material for a class, never a rule. It pairs an authored
 * Incident Room challenge with open questions and what a good answer should mention. The prompts
 * describe the simulation's own mechanics and outcomes; they never change a challenge, a run, or an
 * executable rule of the engine, and they never describe a real provider's behaviour as if it were
 * the rule the simulator applies.
 *
 * The reproducible configuration of each challenge lives beside this module in
 * `scenario-reference.ts`, which derives it from the challenge catalog.
 */

import { INCIDENT_CHALLENGES, getIncidentChallenge } from "@/lib/simulation/challenges";

/** One discussion prompt an educator can ask a class. */
export interface EducatorPrompt {
  /** The stable identifier of the prompt. */
  id: string;
  /** The open question, phrased as a question. */
  question: string;
  /** What a good answer should mention. */
  listeningFor: string;
}

/** The discussion material of one authored challenge. */
export interface EducatorGuide {
  /** The identifier of the challenge the guide belongs to. */
  challengeId: string;
  /** The discussion prompts, in the order a class should take them. */
  prompts: readonly EducatorPrompt[];
}

/** The discussions an educator can lead for the authored challenges. */
export const EDUCATOR_GUIDES = [
  {
    challengeId: "primary-outage",
    prompts: [
      {
        id: "primary-outage-where-to-fall-back",
        question:
          "Northstar Mail is unreachable. Before the class runs the simulation, which providers should the route fall back to, and in what order? What does each choice cost?",
        listeningFor:
          "An unreachable provider rejected before accepting the message, so the fallback is safe. Beacon Send first and Cobalt Relay behind it keeps the route honest: keeping Northstar Mail in the route lets the outage show itself, while removing it gets the message out but hides the outage.",
      },
      {
        id: "primary-outage-hide-the-outage",
        question:
          "Taking Northstar Mail out of the route also gets the simulated message out. What does that result hide from the team that operates the route, and when would they find out?",
        listeningFor:
          "Bypassing the primary delivers the message without exercising the outage. The route stops noticing when Northstar Mail recovers, so the outage goes unobserved.",
      },
    ],
  },
  {
    challengeId: "primary-throttle",
    prompts: [
      {
        id: "primary-throttle-refusal-or-uncertainty",
        question:
          "Northstar Mail throttled the request. How is that answer different from a timeout, and why does the difference change what the route may do next?",
        listeningFor:
          "A throttle is a refusal before acceptance, so the route may safely move to the next provider. A timeout leaves acceptance unknown, so failing over could deliver the message twice and the route must stop.",
      },
      {
        id: "primary-throttle-retry-value",
        question:
          "The challenge lets the learner schedule retries against a provider that is still inside its rate-limit window. What does a retry buy, what does it cost, and when would waiting outside the window make more sense?",
        listeningFor:
          "Inside the same window the retry is refused again, so it costs a round trip and delays the handoff without recovering the message. Waiting outside the window, or letting the breaker stop a provider that keeps refusing, avoids the wasted attempts.",
      },
      {
        id: "primary-throttle-breaker-role",
        question:
          "The pinned breaker opens after two consecutive definitive failures. What does it protect, and why can it never turn an unknown outcome into a failover?",
        listeningFor:
          "It stops the route from asking a provider that keeps refusing. The breaker reacts only to definitive failures; an ambiguous result leaves it neutral and still stops the route.",
      },
    ],
  },
  {
    challengeId: "primary-timeout",
    prompts: [
      {
        id: "primary-timeout-unknown-acceptance",
        question:
          "Northstar Mail timed out. What do we actually know about the simulated message, and why is an unanswered request not the same as a rejection?",
        listeningFor:
          "The provider may already have accepted the message. The outcome is unknown rather than rejected before acceptance, which is why the route cannot safely try another provider.",
      },
      {
        id: "primary-timeout-route-around",
        question:
          "Disabling Northstar Mail lets Beacon Send confirm the simulated delivery. Is that the safer route? What risk is hidden when the primary is removed instead of handled?",
        listeningFor:
          "Routing around the timeout avoids the ambiguity but never exercises the primary, and if Northstar Mail accepted the message before being removed the same message could still arrive from it later. Stopping and reconciling keeps the outcome honest.",
      },
      {
        id: "primary-timeout-reconcile",
        question:
          "After this run stops, what should the operator do next, and why is another attempt before reconciling dangerous?",
        listeningFor:
          "Stop and reconcile with the provider to find out whether the message was accepted. Without an idempotency-protected retry, another attempt could deliver the message a second time.",
      },
    ],
  },
] as const satisfies readonly EducatorGuide[];

/**
 * Reads the educator guide of a challenge.
 *
 * The function returns the guide the interface can show, or `undefined` when the challenge has no
 * guide. It never substitutes another challenge's guide.
 */
export function getEducatorGuide(challengeId: string): EducatorGuide | undefined {
  return EDUCATOR_GUIDES.find((guide) => guide.challengeId === challengeId);
}

/**
 * Checks the educator guides against the authored challenge catalog.
 *
 * The function reports every problem at once, so a missing guide or a malformed prompt is caught
 * before an educator meets it. An empty list means the guides are well formed.
 */
export function validateEducatorGuides(): string[] {
  const issues: string[] = [];
  const seenChallenges = new Set<string>();
  const seenPrompts = new Set<string>();

  for (const guide of EDUCATOR_GUIDES) {
    const challengeId = guide.challengeId;
    if (!getIncidentChallenge(challengeId)) {
      issues.push(`${challengeId}: the guide names a challenge that does not exist.`);
    }
    if (seenChallenges.has(challengeId)) {
      issues.push(`${challengeId}: more than one educator guide names this challenge.`);
    }
    seenChallenges.add(challengeId);

    if (guide.prompts.length < 2) {
      issues.push(`${challengeId}: an educator guide needs at least two discussion prompts.`);
    }
    for (const prompt of guide.prompts) {
      if (seenPrompts.has(prompt.id)) {
        issues.push(`${prompt.id}: more than one discussion prompt has this identifier.`);
      }
      seenPrompts.add(prompt.id);
      if (prompt.question.trim().length === 0) {
        issues.push(`${prompt.id}: the discussion prompt has no question.`);
      } else if (!prompt.question.trim().endsWith("?")) {
        issues.push(`${prompt.id}: the discussion prompt is not phrased as a question.`);
      }
      if (prompt.listeningFor.trim().length === 0) {
        issues.push(`${prompt.id}: the discussion prompt says nothing about what to listen for.`);
      }
    }
  }

  for (const challenge of INCIDENT_CHALLENGES) {
    if (!seenChallenges.has(challenge.id)) {
      issues.push(`${challenge.id}: the challenge has no educator guide.`);
    }
  }

  return issues;
}
