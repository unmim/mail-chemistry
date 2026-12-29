// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { DIAGRAMS, getDiagram, type Diagram } from "@/features/playground/diagrams";
import { UNDERSTAND_CONCEPTS, type UnderstandConcept } from "@/features/playground/understand";
import { DELIVERY_STATE_LABELS } from "@/features/playground/run-labels";
import { DELIVERY_STATES } from "@/lib/simulation/types";

/** The diagrams, read through the published shape. */
const diagrams: readonly Diagram[] = DIAGRAMS;

/** The concepts, read through the published shape. */
const concepts: readonly UnderstandConcept[] = UNDERSTAND_CONCEPTS;

describe("the diagrams", () => {
  it("gives every diagram an identifier, a title, and a summary", () => {
    for (const diagram of diagrams) {
      expect(diagram.id.trim().length).toBeGreaterThan(0);
      expect(diagram.title.trim().length).toBeGreaterThan(0);
      expect(diagram.summary.trim().length).toBeGreaterThan(0);
    }
  });

  it("never repeats an identifier", () => {
    const ids = diagrams.map((diagram) => diagram.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every node a label, a detail, and a known role", () => {
    for (const diagram of diagrams) {
      expect(diagram.nodes.length).toBeGreaterThan(1);
      for (const node of diagram.nodes) {
        expect(node.label.trim().length).toBeGreaterThan(0);
        expect(node.detail.trim().length).toBeGreaterThan(0);
        expect(["start", "attempt", "decision", "stop", "note"]).toContain(node.kind);
      }
    }
  });

  it("never repeats a node identifier inside a diagram", () => {
    for (const diagram of diagrams) {
      const ids = diagram.nodes.map((node) => node.id);

      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("gives every branch a condition and an outcome", () => {
    for (const diagram of diagrams) {
      for (const node of diagram.nodes) {
        for (const branch of node.branches ?? []) {
          expect(branch.condition.trim().length).toBeGreaterThan(0);
          expect(branch.outcome.trim().length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("covers the three mechanics the roadmap names", () => {
    const ids = diagrams.map((diagram) => diagram.id);

    expect(ids).toContain("route-failover");
    expect(ids).toContain("delivery-lifecycle");
    expect(ids).toContain("retry-and-circuit");
  });

  it("names every delivery state with the interface's own label", () => {
    const lifecycle = getDiagram("delivery-lifecycle");
    const text = JSON.stringify(lifecycle ?? []);

    for (const state of DELIVERY_STATES) {
      expect(text).toContain(DELIVERY_STATE_LABELS[state]);
    }
  });

  it("says that only a definitive non-delivering outcome may fail over", () => {
    const route = getDiagram("route-failover");
    const text = JSON.stringify(route ?? []);

    expect(text).toContain("refused the message before accepting it");
    expect(text).toContain("The route stops");
  });

  it("says that a retry repeats the same provider", () => {
    const retry = getDiagram("retry-and-circuit");
    const text = JSON.stringify(retry ?? []);

    expect(text).toContain("It never moves the route to another provider.");
  });

  it("never presents a real provider's behavior as the simulator's rule", () => {
    for (const diagram of diagrams) {
      const text = JSON.stringify(diagram).toLowerCase();

      expect(text).not.toContain("in production");
      expect(text).not.toContain("real provider");
    }
  });
});

describe("getDiagram", () => {
  it("reads a known diagram", () => {
    expect(getDiagram("route-failover")?.title).toBe("How a route moves between providers");
  });

  it("reports an unknown identifier instead of substituting another diagram", () => {
    expect(getDiagram("teleportation")).toBeUndefined();
  });
});

describe("the concepts and their diagrams", () => {
  it("names only diagrams that exist", () => {
    for (const concept of concepts) {
      if (concept.diagramId) {
        expect(getDiagram(concept.diagramId)).toBeDefined();
      }
    }
  });

  it("draws the three mechanics in the concepts that teach them", () => {
    const diagramIds = concepts.map((concept) => concept.diagramId);

    expect(diagramIds).toContain("route-failover");
    expect(diagramIds).toContain("delivery-lifecycle");
    expect(diagramIds).toContain("retry-and-circuit");
  });
});
