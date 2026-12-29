// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The deterministic random source used by the simulation engine.
 *
 * The engine never calls `Math.random()`. Every random decision is drawn from an injected source so
 * that a run can be reproduced from its seed, and so that a test can inject a source that produces a
 * known sequence.
 */

export interface RandomSource {
  /** The seed this source was created from. */
  readonly seed: number;
  /** Returns a number in the half-open interval [0, 1). */
  next(): number;
}

export interface WeightedItem<T> {
  readonly value: T;
  readonly weight: number;
}

export const MIN_SIMULATION_SEED = 0;
export const MAX_SIMULATION_SEED = 4_294_967_295;
export const DEFAULT_SIMULATION_SEED = 1;

const UINT32_RANGE = 4_294_967_296;

/**
 * Creates a reproducible random source from a seed.
 *
 * The generator is mulberry32: a small, well-distributed 32-bit generator whose entire state is the
 * seed. It is not cryptographic and is only used to choose between simulated outcomes.
 */
export function createSeededRandomSource(seed: number): RandomSource {
  if (!isValidSimulationSeed(seed)) {
    throw new RangeError(
      `Simulation seed must be an integer from ${MIN_SIMULATION_SEED} to ${MAX_SIMULATION_SEED}.`,
    );
  }

  let state = seed >>> 0;

  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / UINT32_RANGE;
  }

  return { seed, next };
}

/** Reports whether a value is a seed the engine can run with. */
export function isValidSimulationSeed(seed: number): boolean {
  return Number.isInteger(seed) && seed >= MIN_SIMULATION_SEED && seed <= MAX_SIMULATION_SEED;
}

/**
 * Selects one weighted item using a draw from the [0, 1) interval.
 *
 * The draw is passed in rather than drawn here so that the engine can record exactly which random
 * value produced a decision.
 */
export function selectWeighted<T>(items: readonly WeightedItem<T>[], draw: number): T {
  const lastItem = items[items.length - 1];
  if (!lastItem) {
    throw new RangeError("A weighted selection needs at least one candidate.");
  }
  if (!Number.isFinite(draw) || draw < 0 || draw >= 1) {
    throw new RangeError("A weighted selection needs a draw in the range [0, 1).");
  }

  let totalWeight = 0;
  for (const item of items) {
    if (!Number.isFinite(item.weight) || item.weight <= 0) {
      throw new RangeError("Every weighted candidate needs a positive weight.");
    }
    totalWeight += item.weight;
  }

  let threshold = draw * totalWeight;
  for (const item of items) {
    threshold -= item.weight;
    if (threshold < 0) {
      return item.value;
    }
  }

  // Only reachable through floating-point rounding at the very end of the range.
  return lastItem.value;
}
