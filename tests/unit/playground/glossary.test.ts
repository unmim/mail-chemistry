// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  DELIVERY_STATE_GLOSSARY,
  GLOSSARY_ENTRIES,
  getGlossaryEntry,
} from "@/features/playground/glossary";
import { DELIVERY_STATES } from "@/lib/simulation/types";

describe("the glossary entries", () => {
  it("gives every entry an identifier", () => {
    for (const entry of GLOSSARY_ENTRIES) {
      expect(entry.id.trim().length).toBeGreaterThan(0);
    }
  });

  it("never repeats an identifier", () => {
    const ids = GLOSSARY_ENTRIES.map((entry) => entry.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every entry a term and a definition", () => {
    for (const entry of GLOSSARY_ENTRIES) {
      expect(entry.term.trim().length).toBeGreaterThan(0);
      expect(entry.definition.trim().length).toBeGreaterThan(0);
      expect(entry.inThisPlayground.trim().length).toBeGreaterThan(0);
    }
  });

  it("describes the simulator's own rule", () => {
    for (const entry of GLOSSARY_ENTRIES) {
      const text = entry.inThisPlayground.toLowerCase();
      const describesTheSimulator = ["simulat", "route", "engine", "playground"].some((word) =>
        text.includes(word),
      );

      expect(describesTheSimulator).toBe(true);
    }
  });

  it("never presents a real provider's behavior as the simulator's rule", () => {
    for (const entry of GLOSSARY_ENTRIES) {
      expect(entry.inThisPlayground.toLowerCase()).not.toContain("real provider");
      expect(entry.inThisPlayground.toLowerCase()).not.toContain("in production");
    }
  });

  it("explains the terms the playground uses", () => {
    const ids = GLOSSARY_ENTRIES.map((entry) => entry.id);

    for (const expected of [
      "seed",
      "retry",
      "idempotency",
      "circuit-breaker",
      "rate-limit",
      "quota",
      "failure-mix",
      "latency",
      "availability",
      "reliability",
      "ambiguous",
      "provider-acceptance",
      "failover",
      "fallback",
      "priority",
    ]) {
      expect(ids).toContain(expected);
    }
  });
});

describe("getGlossaryEntry", () => {
  it("reads a known entry", () => {
    const entry = getGlossaryEntry("seed");

    expect(entry?.term).toBe("seed");
  });

  it("reports an unknown identifier instead of substituting another term", () => {
    expect(getGlossaryEntry("teleportation")).toBeUndefined();
  });
});

describe("DELIVERY_STATE_GLOSSARY", () => {
  it("only names known entries", () => {
    const ids = new Set(GLOSSARY_ENTRIES.map((entry) => entry.id));

    for (const entryId of Object.values(DELIVERY_STATE_GLOSSARY)) {
      expect(ids.has(entryId)).toBe(true);
    }
  });

  it("only names delivery states that exist", () => {
    for (const state of Object.keys(DELIVERY_STATE_GLOSSARY)) {
      expect(DELIVERY_STATES).toContain(state);
    }
  });

  it("explains the states whose names use an unexplained word", () => {
    expect(DELIVERY_STATE_GLOSSARY["provider-accepted"]).toBe("provider-acceptance");
    expect(DELIVERY_STATE_GLOSSARY.unknown).toBe("ambiguous");
  });

  it("leaves the plain states without a link", () => {
    expect(DELIVERY_STATE_GLOSSARY["delivery-confirmed"]).toBeUndefined();
    expect(DELIVERY_STATE_GLOSSARY["delivery-failed"]).toBeUndefined();
  });
});
