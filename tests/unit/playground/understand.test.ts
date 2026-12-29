// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { UNDERSTAND_CONCEPTS, getUnderstandConcept } from "@/features/playground/understand";
import { GLOSSARY_ENTRIES } from "@/features/playground/glossary";

describe("the understand concepts", () => {
  it("gives every concept an identifier and a title", () => {
    for (const concept of UNDERSTAND_CONCEPTS) {
      expect(concept.id.trim().length).toBeGreaterThan(0);
      expect(concept.title.trim().length).toBeGreaterThan(0);
    }
  });

  it("never repeats an identifier", () => {
    const ids = UNDERSTAND_CONCEPTS.map((concept) => concept.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every concept all four parts of its explanation", () => {
    for (const concept of UNDERSTAND_CONCEPTS) {
      expect(concept.summary.trim().length).toBeGreaterThan(0);
      expect(concept.inPractice.trim().length).toBeGreaterThan(0);
      expect(concept.inThisPlayground.trim().length).toBeGreaterThan(0);
      expect(concept.example.trim().length).toBeGreaterThan(0);
    }
  });

  it("covers the reliability concepts the roadmap names", () => {
    const ids = UNDERSTAND_CONCEPTS.map((concept) => concept.id);

    for (const expected of [
      "primary-and-fallback",
      "delivery-lifecycle",
      "retries-and-backoff",
      "rate-limits-and-quotas",
      "circuit-breakers",
      "idempotency-and-duplicates",
      "ambiguous-outcomes",
      "delivery-guarantees",
    ]) {
      expect(ids).toContain(expected);
    }
  });

  it("says what the concept means inside the playground", () => {
    for (const concept of UNDERSTAND_CONCEPTS) {
      const text = concept.inThisPlayground.toLowerCase();
      const describesThePlayground = ["simulat", "route", "engine", "playground", "here"].some(
        (word) => text.includes(word),
      );

      expect(describesThePlayground).toBe(true);
    }
  });

  it("never presents a real provider's behavior as the simulator's rule", () => {
    for (const concept of UNDERSTAND_CONCEPTS) {
      const text = concept.inThisPlayground.toLowerCase();

      expect(text).not.toContain("in production");
      expect(text).not.toContain("real provider");
    }
  });

  it("names only glossary terms that exist", () => {
    const glossaryIds = new Set(GLOSSARY_ENTRIES.map((entry) => entry.id));

    for (const concept of UNDERSTAND_CONCEPTS) {
      for (const termId of concept.relatedTerms) {
        expect(glossaryIds.has(termId)).toBe(true);
      }
    }
  });

  it("gives every concept at least one related term", () => {
    for (const concept of UNDERSTAND_CONCEPTS) {
      expect(concept.relatedTerms.length).toBeGreaterThan(0);
    }
  });

  it("keeps the explanation short enough to read at a glance", () => {
    for (const concept of UNDERSTAND_CONCEPTS) {
      expect(concept.summary.length).toBeLessThan(240);
      expect(concept.example.length).toBeLessThan(320);
    }
  });
});

describe("getUnderstandConcept", () => {
  it("reads a known concept", () => {
    const concept = getUnderstandConcept("ambiguous-outcomes");

    expect(concept?.title).toBe("Ambiguous outcomes after a timeout");
  });

  it("reports an unknown identifier instead of substituting another concept", () => {
    expect(getUnderstandConcept("teleportation")).toBeUndefined();
  });
});
