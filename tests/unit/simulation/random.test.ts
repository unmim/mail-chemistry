// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  createSeededRandomSource,
  isValidSimulationSeed,
  MAX_SIMULATION_SEED,
  selectWeighted,
} from "@/lib/simulation/random";

describe("createSeededRandomSource", () => {
  it("matches the deterministic mulberry32 sequence for known seeds", () => {
    const cases: Array<[seed: number, draws: readonly number[]]> = [
      [0, [0.26642920868471265, 0.0003297457005828619, 0.2232720274478197]],
      [1, [0.6270739405881613, 0.002735721180215478, 0.5274470399599522]],
      [42, [0.6011037519201636, 0.44829055899754167, 0.8524657934904099]],
      [4_294_967_295, [0.8964226141106337, 0.189478256739676, 0.7156526781618595]],
    ];

    for (const [seed, expected] of cases) {
      const source = createSeededRandomSource(seed);
      expect(expected.map(() => source.next())).toEqual(expected);
    }
  });

  it("produces the same sequence for the same seed", () => {
    const first = createSeededRandomSource(42);
    const second = createSeededRandomSource(42);

    const firstDraws = [first.next(), first.next(), first.next()];
    const secondDraws = [second.next(), second.next(), second.next()];

    expect(firstDraws).toEqual(secondDraws);
  });

  it("produces a different sequence for a different seed", () => {
    const first = createSeededRandomSource(1);
    const second = createSeededRandomSource(2);

    expect(first.next()).not.toBe(second.next());
  });

  it("keeps every draw inside the half-open unit interval", () => {
    const source = createSeededRandomSource(7);

    for (let draw = 0; draw < 100; draw += 1) {
      const value = source.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("reports the seed it was created from", () => {
    expect(createSeededRandomSource(123).seed).toBe(123);
  });

  it("rejects a seed outside the supported range", () => {
    expect(() => createSeededRandomSource(-1)).toThrowError(RangeError);
    expect(() => createSeededRandomSource(MAX_SIMULATION_SEED + 1)).toThrowError(RangeError);
    expect(() => createSeededRandomSource(1.5)).toThrowError(RangeError);
  });

  it("explains the supported seed range when it rejects a seed", () => {
    expect(() => createSeededRandomSource(-1)).toThrowError(
      "Simulation seed must be an integer from 0 to 4294967295.",
    );
  });
});

describe("isValidSimulationSeed", () => {
  it("accepts the supported range", () => {
    expect(isValidSimulationSeed(0)).toBe(true);
    expect(isValidSimulationSeed(MAX_SIMULATION_SEED)).toBe(true);
  });

  it("rejects values that are not supported seeds", () => {
    expect(isValidSimulationSeed(-1)).toBe(false);
    expect(isValidSimulationSeed(MAX_SIMULATION_SEED + 1)).toBe(false);
    expect(isValidSimulationSeed(2.5)).toBe(false);
    expect(isValidSimulationSeed(Number.NaN)).toBe(false);
  });
});

describe("selectWeighted", () => {
  it("selects the only candidate for any draw", () => {
    const candidates = [{ value: "only", weight: 5 }];

    expect(selectWeighted(candidates, 0)).toBe("only");
    expect(selectWeighted(candidates, 0.999999)).toBe("only");
  });

  it("selects a candidate in proportion to its weight", () => {
    const candidates = [
      { value: "heavy", weight: 9 },
      { value: "light", weight: 1 },
    ];

    expect(selectWeighted(candidates, 0)).toBe("heavy");
    expect(selectWeighted(candidates, 0.5)).toBe("heavy");
    expect(selectWeighted(candidates, 0.95)).toBe("light");
  });

  it("selects the next candidate when the draw lands on a weight boundary", () => {
    const candidates = [
      { value: "first", weight: 1 },
      { value: "second", weight: 1 },
    ];

    expect(selectWeighted(candidates, 0.5)).toBe("second");
  });

  it("rejects a draw outside the unit interval", () => {
    const candidates = [{ value: "only", weight: 1 }];

    expect(() => selectWeighted(candidates, 1)).toThrowError(RangeError);
    expect(() => selectWeighted(candidates, -0.1)).toThrowError(RangeError);
  });

  it("rejects a draw that is not a finite number", () => {
    const candidates = [{ value: "only", weight: 1 }];

    for (const draw of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => selectWeighted(candidates, draw)).toThrowError(RangeError);
    }
  });

  it("rejects an empty candidate list", () => {
    expect(() => selectWeighted([], 0.5)).toThrowError(RangeError);
  });

  it("rejects a candidate without a finite positive weight", () => {
    for (const weight of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => selectWeighted([{ value: "invalid", weight }], 0.5)).toThrowError(RangeError);
    }
  });

  it("names the selection failure in its error message", () => {
    expect(() => selectWeighted([], 0.5)).toThrowError(
      "A weighted selection needs at least one candidate.",
    );
    expect(() => selectWeighted([{ value: "only", weight: 1 }], 1)).toThrowError(
      "A weighted selection needs a draw in the range [0, 1).",
    );
    expect(() => selectWeighted([{ value: "invalid", weight: 0 }], 0.5)).toThrowError(
      "Every weighted candidate needs a positive weight.",
    );
  });
});
