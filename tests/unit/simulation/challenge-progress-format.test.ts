// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { SimulationDocumentError } from "@/lib/simulation/document";
import {
  CHALLENGE_PROGRESS_DOCUMENT_FORMAT,
  CHALLENGE_PROGRESS_FORMAT_VERSION,
  parseChallengeProgress,
  serializeChallengeProgress,
} from "@/lib/simulation/challenge-progress-format";
import type { ChallengeProgress } from "@/lib/simulation/challenge-progress";

const progress: ChallengeProgress = {
  completions: [
    {
      challengeId: "primary-outage",
      challengeVersion: "1.0.0",
      replayKey: "challenge-abc123",
      points: 100,
    },
    {
      challengeId: "primary-timeout",
      challengeVersion: "1.0.0",
      replayKey: "challenge-def456",
      points: 50,
    },
  ],
};

describe("the challenge-progress document", () => {
  it("names its format and its format version", () => {
    const document = serializeChallengeProgress(progress);

    expect(document.format).toBe(CHALLENGE_PROGRESS_DOCUMENT_FORMAT);
    expect(document.formatVersion).toBe(CHALLENGE_PROGRESS_FORMAT_VERSION);
  });

  it("round-trips the completions", () => {
    const document = serializeChallengeProgress(progress);

    expect(parseChallengeProgress(JSON.stringify(document))).toEqual(progress);
  });

  it("writes the same document for the same progress", () => {
    expect(JSON.stringify(serializeChallengeProgress(progress))).toBe(
      JSON.stringify(serializeChallengeProgress(progress)),
    );
  });

  it("rejects a document that is not valid JSON", () => {
    expect(() => parseChallengeProgress("not-json")).toThrow(SimulationDocumentError);
  });

  it("rejects a document of another format", () => {
    const raw = JSON.stringify({ format: "mail-chemistry.scenario", formatVersion: "1.0.0" });

    expect(() => parseChallengeProgress(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects a document of an unsupported format version", () => {
    const raw = JSON.stringify({
      format: CHALLENGE_PROGRESS_DOCUMENT_FORMAT,
      formatVersion: "2.0.0",
      progress: { completions: [] },
    });

    expect(() => parseChallengeProgress(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects a completion that is not an object", () => {
    const raw = JSON.stringify({
      format: CHALLENGE_PROGRESS_DOCUMENT_FORMAT,
      formatVersion: CHALLENGE_PROGRESS_FORMAT_VERSION,
      progress: { completions: ["primary-outage"] },
    });

    expect(() => parseChallengeProgress(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects a completion with a missing field", () => {
    const raw = JSON.stringify({
      format: CHALLENGE_PROGRESS_DOCUMENT_FORMAT,
      formatVersion: CHALLENGE_PROGRESS_FORMAT_VERSION,
      progress: {
        completions: [{ challengeId: "primary-outage", challengeVersion: "1.0.0" }],
      },
    });

    expect(() => parseChallengeProgress(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects points that are not a whole number", () => {
    const raw = JSON.stringify({
      format: CHALLENGE_PROGRESS_DOCUMENT_FORMAT,
      formatVersion: CHALLENGE_PROGRESS_FORMAT_VERSION,
      progress: {
        completions: [
          {
            challengeId: "primary-outage",
            challengeVersion: "1.0.0",
            replayKey: "challenge-abc123",
            points: 12.5,
          },
        ],
      },
    });

    expect(() => parseChallengeProgress(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects more completions than the format supports", () => {
    const raw = JSON.stringify({
      format: CHALLENGE_PROGRESS_DOCUMENT_FORMAT,
      formatVersion: CHALLENGE_PROGRESS_FORMAT_VERSION,
      progress: {
        completions: Array.from({ length: 65 }, (_, index) => ({
          challengeId: `challenge-${index}`,
          challengeVersion: "1.0.0",
          replayKey: `challenge-key-${index}`,
          points: 100,
        })),
      },
    });

    expect(() => parseChallengeProgress(raw)).toThrow(SimulationDocumentError);
  });

  it("rejects a progress that cannot be serialized", () => {
    const broken: ChallengeProgress = {
      completions: [
        {
          challengeId: "primary-outage",
          challengeVersion: "1.0.0",
          replayKey: "challenge-abc123",
          points: -5,
        },
      ],
    };

    expect(() => serializeChallengeProgress(broken)).toThrow(SimulationDocumentError);
  });
});
