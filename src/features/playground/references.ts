// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The technical references behind the learning layer.
 *
 * A reference is a source a learner can check: a published standard, an architecture guide, or a
 * provider's own documentation. Each entry says what it supports, and the wording is careful: a
 * reference describes a general practice or a real provider's documented behavior, never the rule
 * the simulator applies. The interface never fetches anything at runtime — the references are local
 * text with a link.
 *
 * The module is the single owner of the references, so the interface can never show two different
 * sources for the same concept.
 */

/** What kind of source a reference is. */
export type ReferenceKind = "standard" | "engineering-guidance" | "provider-documentation";

/** One source a learner can check. */
export interface Reference {
  /** The stable identifier of the reference. */
  id: string;
  /** The title of the source. */
  title: string;
  /** Who publishes the source. */
  publisher: string;
  /** What kind of source it is. */
  kind: ReferenceKind;
  /** The address of the source. */
  url: string;
  /** What the reference supports in the explanation it is attached to. */
  supports: string;
  /** The day the address was last checked. */
  checkedOn: string;
}

export const REFERENCES = [
  {
    id: "rfc-5321-smtp",
    title: "RFC 5321: Simple Mail Transfer Protocol (SMTP)",
    publisher: "IETF",
    kind: "standard",
    url: "https://www.rfc-editor.org/rfc/rfc5321.html",
    supports:
      "the roles of an originating system, a relay, and a delivery system, and the handoff of responsibility that a success reply creates.",
    checkedOn: "2026-12-17",
  },
  {
    id: "rfc-3461-dsn",
    title: "RFC 3461: SMTP Service Extension for Delivery Status Notifications",
    publisher: "IETF",
    kind: "standard",
    url: "https://www.rfc-editor.org/rfc/rfc3461.html",
    supports:
      "that a positive reply means the server takes responsibility for delivering the message or reporting its failure, and how such a failure is reported later.",
    checkedOn: "2026-12-17",
  },
  {
    id: "rfc-6585-too-many-requests",
    title: "RFC 6585: Additional HTTP Status Codes (429 Too Many Requests)",
    publisher: "IETF",
    kind: "standard",
    url: "https://www.rfc-editor.org/rfc/rfc6585.html",
    supports:
      "the 429 status code a service returns when a client exceeds a rate limit, and the Retry-After header that may accompany it.",
    checkedOn: "2026-12-17",
  },
  {
    id: "rfc-9110-http-semantics",
    title: "RFC 9110: HTTP Semantics",
    publisher: "IETF",
    kind: "standard",
    url: "https://www.rfc-editor.org/rfc/rfc9110.html",
    supports:
      "the definition of an idempotent method, which is the property that makes a repeated request safe.",
    checkedOn: "2026-12-17",
  },
  {
    id: "azure-circuit-breaker-pattern",
    title: "Circuit Breaker pattern",
    publisher: "Microsoft Azure Architecture Center",
    kind: "engineering-guidance",
    url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker",
    supports:
      "the states of a circuit breaker, the cool-down before a recovery probe, and the rule that only a probe may pass while the circuit is half-open.",
    checkedOn: "2026-12-17",
  },
  {
    id: "aws-timeouts-retries-backoff",
    title: "Timeouts, retries, and backoff with jitter",
    publisher: "Amazon Builders' Library",
    kind: "engineering-guidance",
    url: "https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/",
    supports:
      "why a timeout leaves the outcome of a request unknown, why the wait grows after each failure, and why jitter is added to that wait.",
    checkedOn: "2026-12-17",
  },
  {
    id: "aws-idempotent-apis",
    title: "Making retries safe with idempotent APIs",
    publisher: "Amazon Builders' Library",
    kind: "engineering-guidance",
    url: "https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/",
    supports:
      "at-least-once delivery, and how an idempotency token makes a repeated request the same request instead of a second one.",
    checkedOn: "2026-12-17",
  },
  {
    id: "google-sre-handling-overload",
    title: "Handling Overload (The Site Reliability Engineer's Book)",
    publisher: "Google",
    kind: "engineering-guidance",
    url: "https://sre.google/sre-book/handling-overload/",
    supports:
      "retry budgets and why a client has to back off while a service is overloaded instead of adding load to it.",
    checkedOn: "2026-12-17",
  },
  {
    id: "stripe-idempotent-requests",
    title: "Idempotent requests",
    publisher: "Stripe",
    kind: "provider-documentation",
    url: "https://docs.stripe.com/api/idempotent_requests",
    supports:
      "how a provider documents an idempotency key, and what a repeated request with the same key is guaranteed to do.",
    checkedOn: "2026-12-17",
  },
] as const satisfies readonly Reference[];

/** The identifier of a reference. */
export type ReferenceId = (typeof REFERENCES)[number]["id"];

/**
 * Reads a reference.
 *
 * The function returns the reference the interface can show, or `undefined` when the identifier is
 * not one of the known references. It never substitutes a different source.
 */
export function getReference(id: string): Reference | undefined {
  return REFERENCES.find((reference) => reference.id === id);
}
