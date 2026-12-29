// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The Understand layer: the ideas behind the simulation.
 *
 * An understand entry is static reference text about a reliability concept. It never changes an
 * executable rule of the engine, and it never describes a real provider's behaviour as if it were
 * the rule the simulator applies. Each entry has three parts: what the concept is, what it means in
 * real email delivery, and what it means inside this playground — including what the playground
 * deliberately leaves out.
 *
 * The module is the single owner of the entries, so the interface can never show two different
 * versions of the same concept.
 */

import type { GlossaryId } from "@/features/playground/glossary";
import type { DiagramId } from "@/features/playground/diagrams";
import type { ReferenceId } from "@/features/playground/references";

export interface UnderstandConcept {
  /** The stable identifier of the concept. */
  id: string;
  /** The title the interface shows. */
  title: string;
  /** One sentence that says what the concept is. */
  summary: string;
  /** What the concept means in real email delivery. */
  inPractice: string;
  /** What the concept means inside this playground. */
  inThisPlayground: string;
  /** A concrete example the learner can picture. */
  example: string;
  /** The diagram that draws the mechanic this concept explains. */
  diagramId?: DiagramId;
  /** The sources a learner can check this concept against. */
  referenceIds?: readonly ReferenceId[];
  /** The glossary terms the concept builds on. */
  relatedTerms: readonly GlossaryId[];
}

export const UNDERSTAND_CONCEPTS = [
  {
    id: "primary-and-fallback",
    title: "The primary provider and its fallbacks",
    summary:
      "A route tries one provider first and keeps the others in reserve for when the first one cannot deliver.",
    inPractice:
      "In production the primary is the provider you trust most, usually the one with the best deliverability and the contract you actually rely on. The fallbacks exist for the days the primary is unreachable, throttling, or broken. A good route also decides how eagerly it falls back: falling back on every small hiccup hides a broken primary, and never falling back loses the message.",
    inThisPlayground:
      "Here the route is an ordered list of three fictional providers. Priority decides who is tried first, a disabled provider is skipped without an attempt, and the route only moves to a fallback after a definitive, non-delivering outcome. The playground does not model deliverability, inbox placement, sender reputation, or what a fallback costs.",
    example:
      "Northstar Mail is the primary. In the primary-outage challenge it is unreachable, so the route moves to Beacon Send and the message goes out.",
    diagramId: "route-failover",
    referenceIds: ["rfc-5321-smtp"],
    relatedTerms: ["priority", "fallback", "failover"],
  },
  {
    id: "delivery-lifecycle",
    title: "What a provider actually promises",
    summary:
      "Reachability, acceptance, delivery, and inbox placement are four different promises, and a route that treats them as one will be wrong.",
    inPractice:
      "A provider can accept a message and still bounce it later, and acceptance does not mean the message reached an inbox. Real systems therefore separate 'we took the message', 'the downstream provider accepted it', and 'it was delivered'. Most send APIs return an acceptance, and delivery status arrives later — if it arrives at all.",
    inThisPlayground:
      "The playground makes the same separation explicit. An attempt is rejected before acceptance, accepted, confirmed as delivered, failed after acceptance, or unknown. Acceptance stops the route and is never reported as a confirmed delivery. There is no inbox, no spam folder, and no reputation model here.",
    example:
      "A simulated attempt that times out is 'unknown': the provider may already have accepted the message, which is exactly why the route stops.",
    diagramId: "delivery-lifecycle",
    referenceIds: ["rfc-5321-smtp", "rfc-3461-dsn"],
    relatedTerms: ["provider-acceptance", "ambiguous", "availability"],
  },
  {
    id: "retries-and-backoff",
    title: "Retries, backoff, and jitter",
    summary:
      "A retry repeats the same request, backoff waits longer between attempts, and jitter spreads those waits so many clients do not return at once.",
    inPractice:
      "A failed request is often worth repeating. Repeating it immediately adds load to a service that is already struggling, so production clients wait — growing the delay after each failure — and add jitter, so a fleet of clients does not retry in lockstep and create a retry storm.",
    inThisPlayground:
      "The retry limit caps how many extra attempts one provider gets. Backoff and jitter add simulated delay to the run's clock, and the jitter is drawn from the seeded random source, so the run stays reproducible. A retry never moves the route to another provider: it repeats the same one, and only after a definitive, non-delivering outcome.",
    example:
      "In the rate-limiting challenge, a retry lands inside the same rate-limit window and is refused again, so the attempt cost a round trip and bought nothing.",
    diagramId: "retry-and-circuit",
    referenceIds: ["aws-timeouts-retries-backoff", "google-sre-handling-overload"],
    relatedTerms: ["retry", "seed", "latency"],
  },
  {
    id: "rate-limits-and-quotas",
    title: "Rate limits and quotas",
    summary:
      "A rate limit caps how much you may send inside a window; a quota caps how much you may send in total.",
    inPractice:
      "Providers limit traffic for capacity and fairness: a per-second or per-minute cap on requests, and a daily or monthly cap on messages or recipients. A rate limit usually means 'try later'; a quota means 'wait until the period resets' or 'upgrade'.",
    inThisPlayground:
      "Both limits make the provider refuse the request before acceptance, so the route may safely move on. The rate limit only becomes observable inside a route once a provider can be attempted more than once, and the quota only matters when a route sends more than the cap.",
    example:
      "The rate-limiting challenge pins a provider that allows one request per minute, so the first request is refused — and so is the retry that follows it.",
    referenceIds: ["rfc-6585-too-many-requests"],
    relatedTerms: ["rate-limit", "quota"],
  },
  {
    id: "circuit-breakers",
    title: "Circuit breakers and recovery",
    summary:
      "A circuit breaker stops calling a service that keeps failing, and lets a single probe through after a cool-down.",
    inPractice:
      "When a dependency is failing, calling it again usually makes things worse. A circuit breaker opens after a number of failures, stops the calls, and after a cool-down allows one probe; a successful probe closes it again. The breaker protects the failing dependency and the caller from each other.",
    inThisPlayground:
      "The breaker reacts only to definitive failures. An ambiguous result leaves it neutral, so an unknown outcome can never turn into a failover. Once it opens, the route stops retrying that provider and moves on; after the recovery timeout the engine may send one recovery probe.",
    example:
      "The rate-limiting challenge pins a breaker with a failure threshold of two, so a provider that refuses twice stops being asked inside the same run.",
    diagramId: "retry-and-circuit",
    referenceIds: ["azure-circuit-breaker-pattern", "google-sre-handling-overload"],
    relatedTerms: ["circuit-breaker", "retry"],
  },
  {
    id: "idempotency-and-duplicates",
    title: "Idempotency and the duplicate-send risk",
    summary:
      "If you cannot tell whether a send succeeded, sending again may send twice; an idempotency key makes the repeat safe.",
    inPractice:
      "Most send APIs accept an idempotency key: the same key means 'the same message, not a new one'. Repeating a request with the same key is then safe, which is what lets a client retry after a timeout. Without such a key, a timeout leaves one unpleasant choice: risk a duplicate, or leave the send unresolved.",
    inThisPlayground:
      "Only a simulated provider that declares the idempotency capability can be asked again after an ambiguous result, and only when the run explicitly opts in. Northstar Mail and Beacon Send declare it; Cobalt Relay does not. The engine never assumes a provider supports it.",
    example:
      "Cobalt Relay times out and cannot be asked again, so the route stops rather than send the same message twice.",
    referenceIds: ["rfc-9110-http-semantics", "aws-idempotent-apis", "stripe-idempotent-requests"],
    relatedTerms: ["idempotency", "ambiguous"],
  },
  {
    id: "ambiguous-outcomes",
    title: "Ambiguous outcomes after a timeout",
    summary:
      "A timeout says nothing about whether the message was taken, so the safe response is to stop and reconcile.",
    inPractice:
      "When a connection drops or a request times out, the sender usually cannot tell whether the provider accepted the message. The message may be sitting in the provider's queue, or it may never have arrived. Production systems answer this with reconciliation — asking the provider what happened — instead of sending again.",
    inThisPlayground:
      "An ambiguous result stops the route, because a failover here could deliver the message a second time. The playground chooses an unresolved send over a duplicate. It cannot reconcile for you: it stops, and it says why.",
    example:
      "In the ambiguous-timeout challenge, Northstar Mail times out, the route stops with the delivery state 'unknown', and the trade-off explains what reconciling would mean in a real system.",
    referenceIds: ["aws-timeouts-retries-backoff"],
    relatedTerms: ["ambiguous", "failover", "provider-acceptance"],
  },
  {
    id: "delivery-guarantees",
    title: "At-least-once and exactly-once",
    summary:
      "Email delivery is usually at-least-once at best, and exactly-once is a promise no ordinary send API makes.",
    inPractice:
      "Most messaging systems promise at-least-once delivery: the message may be delivered more than once. Exactly-once delivery exists only in a narrow sense — inside one provider's own deduplication, keyed by an idempotency key — and never across the boundary between your code and the provider's.",
    inThisPlayground:
      "The playground takes the conservative side. It never delivers twice on purpose, it reports an unknown result as unknown, and it stops rather than guessing. The learner is asked to choose between an unresolved send and a possible duplicate, which is the trade real systems make too.",
    example:
      "The ambiguous-timeout challenge scores the safe stop as the expected outcome, because a duplicate is usually worse than an unresolved send.",
    referenceIds: ["aws-idempotent-apis", "stripe-idempotent-requests"],
    relatedTerms: ["idempotency", "ambiguous", "failover"],
  },
] as const satisfies readonly UnderstandConcept[];

/** The identifier of an understand concept. */
export type UnderstandId = (typeof UNDERSTAND_CONCEPTS)[number]["id"];

/**
 * Reads an understand concept.
 *
 * The function returns the concept the interface can show, or `undefined` when the identifier is not
 * one of the known concepts. It never substitutes a different concept's text.
 */
export function getUnderstandConcept(id: string): UnderstandConcept | undefined {
  return UNDERSTAND_CONCEPTS.find((concept) => concept.id === id);
}
