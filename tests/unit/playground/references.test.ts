// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { REFERENCES, getReference, type Reference } from "@/features/playground/references";
import { UNDERSTAND_CONCEPTS, type UnderstandConcept } from "@/features/playground/understand";

/** The references, read through the published shape. */
const references: readonly Reference[] = REFERENCES;

/** The concepts, read through the published shape. */
const concepts: readonly UnderstandConcept[] = UNDERSTAND_CONCEPTS;

describe("the references", () => {
  it("gives every reference an identifier, a title, and a publisher", () => {
    for (const reference of references) {
      expect(reference.id.trim().length).toBeGreaterThan(0);
      expect(reference.title.trim().length).toBeGreaterThan(0);
      expect(reference.publisher.trim().length).toBeGreaterThan(0);
    }
  });

  it("never repeats an identifier", () => {
    const ids = references.map((reference) => reference.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("points at an address a reader can open", () => {
    for (const reference of references) {
      expect(reference.url.startsWith("https://")).toBe(true);
    }
  });

  it("records the day the address was checked", () => {
    for (const reference of references) {
      expect(reference.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("says what the reference supports", () => {
    for (const reference of references) {
      expect(reference.supports.trim().length).toBeGreaterThan(0);
    }
  });

  it("names the kind of source it is", () => {
    for (const reference of references) {
      expect(["standard", "engineering-guidance", "provider-documentation"]).toContain(
        reference.kind,
      );
    }
  });

  it("never presents a reference as the simulator's rule", () => {
    for (const reference of references) {
      const text = reference.supports.toLowerCase();

      expect(text).not.toContain("playground");
      expect(text).not.toContain("simulator");
      expect(text).not.toContain("simulated");
    }
  });
});

describe("getReference", () => {
  it("reads a known reference", () => {
    expect(getReference("rfc-5321-smtp")?.publisher).toBe("IETF");
  });

  it("reports an unknown identifier instead of substituting another source", () => {
    expect(getReference("rfc-99999-nothing")).toBeUndefined();
  });
});

describe("the concepts and their references", () => {
  it("names only references that exist", () => {
    for (const concept of concepts) {
      for (const referenceId of concept.referenceIds ?? []) {
        expect(getReference(referenceId)).toBeDefined();
      }
    }
  });

  it("gives every concept at least one source to check", () => {
    for (const concept of concepts) {
      expect((concept.referenceIds ?? []).length).toBeGreaterThan(0);
    }
  });

  it("uses every reference at least once", () => {
    const used = new Set<string>(concepts.flatMap((concept) => concept.referenceIds ?? []));

    for (const reference of references) {
      expect(used.has(reference.id)).toBe(true);
    }
  });
});
