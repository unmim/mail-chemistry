// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The glossary of the playground's own vocabulary.
 *
 * A glossary entry is static reference text about the simulation's concepts. It never changes an
 * executable rule of the engine, and it never describes a real provider's behavior as if it were the
 * rule the simulator applies. Each entry has two parts: what the word means in general, and what
 * the word means inside this playground.
 *
 * The module is the single owner of the entries, so the interface can never show two different
 * definitions for the same term.
 */

import type { DeliveryState } from "@/lib/simulation/types";

export interface GlossaryEntry {
  /** The stable identifier of the entry. */
  id: string;
  /** The word or phrase the interface shows. */
  term: string;
  /** What the term means in general. */
  definition: string;
  /** What the term means inside this playground. */
  inThisPlayground: string;
}

export const GLOSSARY_ENTRIES = [
  {
    id: "availability",
    term: "reachability",
    definition:
      "The share of attempts that reach a service at all, as opposed to the share of attempts that succeed once they arrive.",
    inThisPlayground:
      "A simulated provider that is not reachable never receives the request, so the route may safely move on to the next provider.",
  },
  {
    id: "reliability",
    term: "delivery confirmation rate",
    definition:
      "The share of attempts that reach a service and end in a confirmed result, rather than in a failure.",
    inThisPlayground:
      "A reachable simulated attempt either confirms the delivery or produces one of the failures in that provider's failure mix.",
  },
  {
    id: "latency",
    term: "latency",
    definition: "The time a service takes to answer a request.",
    inThisPlayground:
      "The playground draws the simulated response time from the provider's latency range and adds it to the total simulated latency of the run.",
  },
  {
    id: "rate-limit",
    term: "rate limit",
    definition:
      "A cap on how many requests a service accepts inside a time window. A request beyond the cap is refused.",
    inThisPlayground:
      "A rate-limited simulated provider refuses the request before acceptance, so the route may safely move on to the next provider.",
  },
  {
    id: "quota",
    term: "quota",
    definition:
      "A cap on the total number of requests or messages a service accepts over its lifetime.",
    inThisPlayground:
      "An exhausted simulated quota refuses the request before acceptance, so the route may safely move on to the next provider.",
  },
  {
    id: "failure-mix",
    term: "failure mix",
    definition:
      "The relative weights of the different failures an attempt can produce. A higher weight means a more likely failure.",
    inThisPlayground:
      "The playground draws the failure of a reachable attempt from this mix using the seeded random source, so the run stays reproducible.",
  },
  {
    id: "seed",
    term: "seed",
    definition:
      "The number that starts a random source. The same seed and the same inputs produce the same decisions every time.",
    inThisPlayground:
      "The same providers, scenario, policies, and seed always produce the same attempts and explanations, so a simulated run can be shared and replayed exactly.",
  },
  {
    id: "retry",
    term: "retry",
    definition:
      "Another attempt on the same service after the first one failed. A retry repeats the same request; it does not switch to another service.",
    inThisPlayground:
      "A retry never moves the route to another provider. The route only moves after a definitive, non-delivering outcome.",
  },
  {
    id: "idempotency",
    term: "idempotency key",
    definition:
      "A token that lets a service recognize a repeated request as the same one, so repeating it cannot create a second message.",
    inThisPlayground:
      "Only a simulated provider that declares the idempotency capability can be asked again after an ambiguous result, and only when the run explicitly opts in. Northstar Mail and Beacon Send declare it; Cobalt Relay does not.",
  },
  {
    id: "circuit-breaker",
    term: "circuit breaker",
    definition:
      "A routing aid that stops a client from calling a service that keeps failing, until the service has had time to recover.",
    inThisPlayground:
      "After the failure threshold, the route stops retrying that provider. Once the recovery timeout has passed, the engine may send one recovery probe. The breaker only reacts to definitive failures, so it never turns an ambiguous result into a fallback.",
  },
  {
    id: "ambiguous",
    term: "ambiguous outcome",
    definition:
      "A result that does not say clearly whether the message was accepted. It may have been accepted, and it may not have been.",
    inThisPlayground:
      "An ambiguous result stops the route, because another attempt could deliver the message twice.",
  },
  {
    id: "provider-acceptance",
    term: "provider acceptance",
    definition:
      "The point where a service takes responsibility for a message. Acceptance is not the same as a confirmed delivery.",
    inThisPlayground:
      "Acceptance stops the route, and it is never reported as a confirmed delivery.",
  },
  {
    id: "failover",
    term: "failover",
    definition: "Moving from one service to another after the first one could not do the job.",
    inThisPlayground:
      "The playground only allows a failover after a definitive, non-delivering outcome. An ambiguous or timed-out acceptance stops the route.",
  },
  {
    id: "fallback",
    term: "fallback provider",
    definition:
      "The next service in the route that takes over when the first one could not do the job.",
    inThisPlayground:
      "A simulated fallback provider is only attempted after a definitive, non-delivering outcome, because an ambiguous result stops the route.",
  },
  {
    id: "priority",
    term: "priority",
    definition: "The order in which a client tries its configured services.",
    inThisPlayground:
      "The playground tries the enabled providers in ascending priority order, and a disabled provider is skipped without an attempt.",
  },
] as const;

/** The identifier of a glossary entry. */
export type GlossaryId = (typeof GLOSSARY_ENTRIES)[number]["id"];

/**
 * The glossary entry that explains a delivery state.
 *
 * The map covers the states whose name uses a word the interface does not explain elsewhere. A
 * state that is missing from the map simply has no inline link.
 */
export const DELIVERY_STATE_GLOSSARY: Partial<Record<DeliveryState, GlossaryId>> = {
  "rejected-before-acceptance": "provider-acceptance",
  "provider-accepted": "provider-acceptance",
  unknown: "ambiguous",
};

/**
 * Reads a glossary entry.
 *
 * The function returns the entry the interface can show, or `undefined` when the identifier is not
 * one of the known terms. It never substitutes a different term's definition.
 */
export function getGlossaryEntry(id: string): GlossaryEntry | undefined {
  return GLOSSARY_ENTRIES.find((entry) => entry.id === id);
}
