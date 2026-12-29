// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  CHALLENGE_DOCUMENT_FORMAT,
  CHALLENGE_FORMAT_VERSION,
  SimulationDocumentError,
} from "@/lib/simulation/document";
import { parseChallenge, serializeChallenge } from "@/lib/simulation/challenge-format";
import type { Challenge } from "@/lib/simulation/challenge";

function fixtureChallenge(): Challenge {
  return {
    id: "primary-outage",
    version: "1.0.0",
    title: "The primary provider is down",
    learningObjective: "A definitive failure before acceptance makes it safe to fall back.",
    premise: "Northstar Mail is down and the release announcement has to go out.",
    scenarioId: "fallback-success",
    seed: 1,
    route: [
      { providerId: "northstar", enabled: true, priority: 1 },
      { providerId: "beacon", enabled: true, priority: 2 },
      { providerId: "cobalt", enabled: true, priority: 3 },
    ],
    availableControls: ["provider-order", "provider-enablement", "seed"],
    simulationRules: [
      "The route only moves to the next provider after a definitive, non-delivering outcome.",
      "An ambiguous result stops the route.",
    ],
    expectedOutcome: {
      status: "simulated-delivery-confirmed",
      attemptedProviderIds: ["northstar", "beacon"],
      attemptStates: ["rejected-before-acceptance", "delivery-confirmed"],
      finalProviderId: "beacon",
      explanation:
        "Northstar Mail rejected before accepting the message, so Beacon Send could safely take it.",
    },
    acceptableOutcomes: [
      {
        status: "simulated-delivery-confirmed",
        attemptedProviderIds: ["northstar", "cobalt"],
        attemptStates: ["rejected-before-acceptance", "delivery-confirmed"],
        finalProviderId: "cobalt",
        explanation:
          "Northstar Mail rejected before accepting the message, so Cobalt Relay could safely take it.",
      },
    ],
    tradeOff: "A faster fallback costs the route a provider it trusts less.",
    score: { expectedPoints: 100, acceptablePoints: 50 },
    hints: [
      {
        title: "Look at the first attempt",
        body: "A rejection before acceptance is different from an ambiguous result.",
      },
    ],
    retryPolicy: {
      maxRetries: 1,
      backoffMs: 500,
      jitterMs: 0,
      retryAmbiguousWithIdempotency: false,
    },
    circuitBreakerPolicy: {
      enabled: false,
      failureThreshold: 2,
      recoveryTimeoutMs: 1_000,
      successThreshold: 1,
    },
  };
}

function documentFor(challenge: unknown): string {
  return JSON.stringify({
    format: CHALLENGE_DOCUMENT_FORMAT,
    formatVersion: CHALLENGE_FORMAT_VERSION,
    challenge,
  });
}

describe("serializeChallenge", () => {
  it("wraps the challenge in a versioned document", () => {
    const document = serializeChallenge(fixtureChallenge());

    expect(document.format).toBe(CHALLENGE_DOCUMENT_FORMAT);
    expect(document.formatVersion).toBe(CHALLENGE_FORMAT_VERSION);
    expect(document.challenge.id).toBe("primary-outage");
  });

  it("writes the same document for the same challenge", () => {
    const first = JSON.stringify(serializeChallenge(fixtureChallenge()));
    const second = JSON.stringify(serializeChallenge(fixtureChallenge()));

    expect(first).toBe(second);
  });

  it("refuses to serialize a challenge that breaks the authoring rules", () => {
    const broken = { ...fixtureChallenge(), scenarioId: "gone" };

    expect(() => serializeChallenge(broken)).toThrow(SimulationDocumentError);
  });
});

describe("parseChallenge", () => {
  it("reads the challenge back unchanged", () => {
    const challenge = fixtureChallenge();
    const raw = JSON.stringify(serializeChallenge(challenge));

    expect(parseChallenge(raw)).toEqual(challenge);
  });

  it("reads a challenge without a score or hints", () => {
    const challenge = fixtureChallenge();
    const raw = JSON.stringify(
      serializeChallenge({ ...challenge, score: undefined, hints: undefined }),
    );

    expect(parseChallenge(raw).score).toBeUndefined();
    expect(parseChallenge(raw).hints).toBeUndefined();
  });

  it("rejects a document that is not valid JSON", () => {
    expect(() => parseChallenge("not-json")).toThrow(SimulationDocumentError);
  });

  it("rejects an empty document", () => {
    expect(() => parseChallenge("")).toThrow(SimulationDocumentError);
  });

  it("rejects a document of another format", () => {
    const raw = JSON.stringify({
      format: "mail-chemistry.scenario",
      formatVersion: CHALLENGE_FORMAT_VERSION,
      challenge: {},
    });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects an unsupported format version", () => {
    const raw = JSON.stringify({
      format: CHALLENGE_DOCUMENT_FORMAT,
      formatVersion: "9.0.0",
      challenge: fixtureChallenge(),
    });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects a document without a challenge", () => {
    const raw = JSON.stringify({
      format: CHALLENGE_DOCUMENT_FORMAT,
      formatVersion: CHALLENGE_FORMAT_VERSION,
    });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects an unknown control", () => {
    const raw = documentFor({ ...fixtureChallenge(), availableControls: ["teleportation"] });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects an unknown status", () => {
    const challenge = fixtureChallenge();
    const raw = documentFor({
      ...challenge,
      expectedOutcome: { ...challenge.expectedOutcome, status: "simulated-teleported" },
    });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects an unknown delivery state", () => {
    const challenge = fixtureChallenge();
    const raw = documentFor({
      ...challenge,
      expectedOutcome: { ...challenge.expectedOutcome, attemptStates: ["teleported"] },
    });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects an outcome that continues the route after an acceptance", () => {
    const challenge = fixtureChallenge();
    const raw = documentFor({
      ...challenge,
      expectedOutcome: {
        ...challenge.expectedOutcome,
        attemptStates: ["provider-accepted", "delivery-confirmed"],
      },
    });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects a route entry with an unusable behavior profile", () => {
    const challenge = fixtureChallenge();
    const raw = documentFor({
      ...challenge,
      route: [
        {
          ...challenge.route[0]!,
          behavior: { ...challenge.route[0]!.behavior, availability: 5 },
        },
      ],
    });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects a challenge that breaks the authoring rules", () => {
    const raw = documentFor({ ...fixtureChallenge(), scenarioId: "gone" });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects a challenge whose score does not reward the expected outcome", () => {
    const raw = documentFor({
      ...fixtureChallenge(),
      score: { expectedPoints: 10, acceptablePoints: 10 },
    });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects a challenge with an over-long title", () => {
    const raw = documentFor({ ...fixtureChallenge(), title: "x".repeat(201) });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects an oversized document", () => {
    const raw = documentFor({ ...fixtureChallenge(), premise: "x".repeat(2_000_001) });

    expect(() => parseChallenge(raw)).toThrow(SimulationDocumentError);
  });
});
