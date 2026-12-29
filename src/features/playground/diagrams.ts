// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The diagrams of the playground's mechanics.
 *
 * A diagram is reference material that draws a shape the learner would otherwise have to imagine:
 * how a route moves down its fallback chain, how a delivery state changes along the message
 * lifecycle, and how a retry and a circuit breaker behave. It is never a rule of the engine, and it
 * never describes a real provider's behavior as if it were the rule the simulator applies.
 *
 * The module is the single owner of the diagrams, so the interface can never show two different
 * diagrams for the same mechanic. The delivery states are named with the interface's own labels, so
 * a diagram cannot drift away from the words the result panel uses.
 */

import { DELIVERY_STATE_LABELS } from "@/features/playground/run-labels";

/** The role a node plays in a diagram. */
export type DiagramNodeKind = "start" | "attempt" | "decision" | "stop" | "note";

/** One way out of a node. */
export interface DiagramBranch {
  /** The condition that leads to this way out. */
  condition: string;
  /** What the engine does when the condition holds. */
  outcome: string;
}

/** One step of a diagram. */
export interface DiagramNode {
  /** The identifier of the node, unique inside its diagram. */
  id: string;
  /** The role the node plays. */
  kind: DiagramNodeKind;
  /** What the node says. */
  label: string;
  /** The detail that explains the node. */
  detail: string;
  /** The ways out of the node, when it has more than one. */
  branches?: readonly DiagramBranch[];
}

/** A diagram of one mechanic. */
export interface Diagram {
  /** The stable identifier of the diagram. */
  id: string;
  /** The title the interface shows. */
  title: string;
  /** One sentence that says what the diagram shows. */
  summary: string;
  /** The steps of the diagram, in the order the engine walks them. */
  nodes: readonly DiagramNode[];
}

/** The two ways out of an attempt: the safe one and the stopping one. */
const ATTEMPT_BRANCHES: readonly DiagramBranch[] = [
  {
    condition: "The provider refused the message before accepting it, or it was unreachable.",
    outcome: "The route may move to the next enabled provider.",
  },
  {
    condition:
      "The provider accepted the message, confirmed the delivery, or the outcome stayed unknown.",
    outcome: "The route stops, because another attempt could deliver the message twice.",
  },
];

export const DIAGRAMS = [
  {
    id: "route-failover",
    title: "How a route moves between providers",
    summary:
      "A route walks its providers in priority order and moves on only after an outcome that definitively did not deliver.",
    nodes: [
      {
        id: "route-start",
        kind: "start",
        label: "The route starts at the enabled provider with the lowest priority number.",
        detail: "A disabled provider is skipped without an attempt.",
      },
      {
        id: "route-attempt",
        kind: "attempt",
        label: "The provider is attempted.",
        detail: "The engine resolves the attempt into exactly one delivery state.",
        branches: ATTEMPT_BRANCHES,
      },
      {
        id: "route-next",
        kind: "attempt",
        label: "The next enabled provider is attempted, in priority order.",
        detail: "The same rule applies to every provider in the route.",
        branches: ATTEMPT_BRANCHES,
      },
      {
        id: "route-exhausted",
        kind: "stop",
        label: "Every enabled provider failed before acceptance.",
        detail:
          "The run ends as a simulated failure: the message was never accepted, and nothing was delivered twice.",
      },
    ],
  },
  {
    id: "delivery-lifecycle",
    title: "The delivery states and what each one means",
    summary:
      "An attempt ends in one of five states, and only one of them leaves the route free to move on.",
    nodes: [
      {
        id: "lifecycle-request",
        kind: "start",
        label: "The provider receives the request.",
        detail: "The attempt begins. Nothing is known about the message yet.",
      },
      {
        id: "lifecycle-accepted",
        kind: "decision",
        label: "Did the provider take responsibility for the message?",
        detail:
          "A rejection, an unreachable provider, a rate limit, and an exhausted quota all answer no. An acceptance answers yes.",
        branches: [
          {
            condition: "No: the provider refused before accepting, or it was unreachable.",
            outcome: `The delivery state is "${DELIVERY_STATE_LABELS["rejected-before-acceptance"]}". The route may fail over.`,
          },
          {
            condition: "Yes: the provider accepted the message.",
            outcome: `The delivery state is "${DELIVERY_STATE_LABELS["provider-accepted"]}". The route stops, because a second attempt could deliver the message twice.`,
          },
        ],
      },
      {
        id: "lifecycle-confirmed",
        kind: "decision",
        label: "Did the provider confirm the delivery?",
        detail: "An acceptance is not a confirmation, and a confirmation may never arrive.",
        branches: [
          {
            condition: "Yes: the provider confirmed the delivery.",
            outcome: `The delivery state is "${DELIVERY_STATE_LABELS["delivery-confirmed"]}". The run reports a simulated delivery.`,
          },
          {
            condition: "No: the provider reported a failure after it had accepted.",
            outcome: `The delivery state is "${DELIVERY_STATE_LABELS["delivery-failed"]}". The route stops, because the message was accepted and then lost.`,
          },
          {
            condition: "No: the provider never answered at all.",
            outcome: `The delivery state is "${DELIVERY_STATE_LABELS.unknown}". The route stops, because the provider may already have accepted the message.`,
          },
        ],
      },
    ],
  },
  {
    id: "retry-and-circuit",
    title: "How a retry and a circuit breaker behave",
    summary:
      "A retry repeats the same provider, and a circuit breaker keeps the route from asking a provider that keeps failing.",
    nodes: [
      {
        id: "retry-definitive",
        kind: "start",
        label: "An attempt ends in a definitive, non-delivering outcome.",
        detail: "The provider refused the message before accepting it.",
      },
      {
        id: "retry-budget",
        kind: "decision",
        label: "Is there retry budget left?",
        detail: "The retry limit caps how many extra attempts one provider receives.",
        branches: [
          {
            condition: "Yes: the provider is asked again, after the backoff and the jitter.",
            outcome:
              "The retry repeats the same provider. It never moves the route to another provider.",
          },
          {
            condition: "No: the retry budget is spent.",
            outcome:
              "The route may move to the next enabled provider, because the outcome was definitive.",
          },
        ],
      },
      {
        id: "retry-circuit",
        kind: "decision",
        label: "Has the provider reached the circuit breaker's failure threshold?",
        detail: "The breaker only reacts to definitive failures.",
        branches: [
          {
            condition: "No: the circuit stays closed.",
            outcome: "The provider is attempted normally.",
          },
          {
            condition: "Yes: the circuit opens.",
            outcome:
              "The route stops asking this provider. The circuit stays open until its cool-down elapses.",
          },
        ],
      },
      {
        id: "retry-probe",
        kind: "attempt",
        label: "After the cool-down, one recovery probe is allowed.",
        detail:
          "A failed or ambiguous probe reopens the circuit. A successful probe closes it again.",
      },
      {
        id: "retry-ambiguous",
        kind: "note",
        label: "An ambiguous outcome never moves the route.",
        detail:
          "It stays neutral for the circuit breaker. The single exception is an idempotency-protected retry: a provider that declares the idempotency capability may be asked again when the run explicitly opts in.",
      },
    ],
  },
] as const satisfies readonly Diagram[];

/** The identifier of a diagram. */
export type DiagramId = (typeof DIAGRAMS)[number]["id"];

/**
 * Reads a diagram.
 *
 * The function returns the diagram the interface can show, or `undefined` when the identifier is not
 * one of the known diagrams. It never substitutes a different diagram.
 */
export function getDiagram(id: string): Diagram | undefined {
  return DIAGRAMS.find((diagram) => diagram.id === id);
}
