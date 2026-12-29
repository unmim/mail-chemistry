// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  beginProbeIfReady,
  classifyCircuitOutcome,
  createCircuitBreakerState,
  DEFAULT_CIRCUIT_BREAKER_POLICY,
  permitsAttemptAt,
  recordCircuitOutcome,
  resolveCircuitBreakerPolicy,
  type CircuitBreakerState,
} from "@/lib/simulation/circuit-breaker";

const enabledPolicy = resolveCircuitBreakerPolicy({ failureThreshold: 2 });

function failedState(state: CircuitBreakerState, nowMs = 0): CircuitBreakerState {
  return recordCircuitOutcome({
    state,
    outcomeClass: "failure",
    nowMs,
    policy: enabledPolicy,
  }).state;
}

describe("resolveCircuitBreakerPolicy", () => {
  it("keeps the breaker out of a run without a policy", () => {
    expect(resolveCircuitBreakerPolicy(undefined)).toEqual({
      ...DEFAULT_CIRCUIT_BREAKER_POLICY,
      enabled: false,
    });
  });

  it("fills in the defaults when a policy is supplied", () => {
    expect(resolveCircuitBreakerPolicy({})).toEqual({
      enabled: true,
      failureThreshold: DEFAULT_CIRCUIT_BREAKER_POLICY.failureThreshold,
      recoveryTimeoutMs: DEFAULT_CIRCUIT_BREAKER_POLICY.recoveryTimeoutMs,
      successThreshold: DEFAULT_CIRCUIT_BREAKER_POLICY.successThreshold,
    });
  });

  it("keeps the supplied values", () => {
    expect(
      resolveCircuitBreakerPolicy({
        failureThreshold: 4,
        recoveryTimeoutMs: 1_000,
        successThreshold: 2,
      }),
    ).toEqual({
      enabled: true,
      failureThreshold: 4,
      recoveryTimeoutMs: 1_000,
      successThreshold: 2,
    });
  });
});

describe("classifyCircuitOutcome", () => {
  it("counts a confirmed delivery and an acceptance as a success", () => {
    expect(classifyCircuitOutcome("delivery-confirmed")).toBe("success");
    expect(classifyCircuitOutcome("provider-accepted")).toBe("success");
  });

  it("counts a definitive refusal and a failed delivery as a failure", () => {
    expect(classifyCircuitOutcome("rejected-before-acceptance")).toBe("failure");
    expect(classifyCircuitOutcome("delivery-failed")).toBe("failure");
  });

  it("counts an unknown acceptance as neutral", () => {
    expect(classifyCircuitOutcome("unknown")).toBe("neutral");
  });
});

describe("recordCircuitOutcome", () => {
  it("leaves the state alone when the breaker is not part of the run", () => {
    const state = createCircuitBreakerState();
    const transition = recordCircuitOutcome({
      state,
      outcomeClass: "failure",
      nowMs: 0,
      policy: resolveCircuitBreakerPolicy(undefined),
    });

    expect(transition.changed).toBe(false);
    expect(transition.state).toBe(state);
  });

  it("counts a failure without opening the circuit below the threshold", () => {
    const transition = recordCircuitOutcome({
      state: createCircuitBreakerState(),
      outcomeClass: "failure",
      nowMs: 0,
      policy: enabledPolicy,
    });

    expect(transition.changed).toBe(false);
    expect(transition.state.state).toBe("closed");
    expect(transition.state.consecutiveFailures).toBe(1);
  });

  it("opens the circuit when the failure threshold is reached", () => {
    const transition = recordCircuitOutcome({
      state: failedState(createCircuitBreakerState()),
      outcomeClass: "failure",
      nowMs: 500,
      policy: enabledPolicy,
    });

    expect(transition.changed).toBe(true);
    expect(transition.from).toBe("closed");
    expect(transition.to).toBe("open");
    expect(transition.state.openedAtMs).toBe(500);
    expect(transition.reason).toContain("opened after 2 consecutive failures");
  });

  it("resets the failure count after a success", () => {
    const transition = recordCircuitOutcome({
      state: failedState(createCircuitBreakerState()),
      outcomeClass: "success",
      nowMs: 0,
      policy: enabledPolicy,
    });

    expect(transition.state.consecutiveFailures).toBe(0);
    expect(transition.state.consecutiveSuccesses).toBe(1);
    expect(transition.state.state).toBe("closed");
  });

  it("keeps an unknown outcome out of the failure count", () => {
    const transition = recordCircuitOutcome({
      state: failedState(createCircuitBreakerState()),
      outcomeClass: "neutral",
      nowMs: 0,
      policy: enabledPolicy,
    });

    expect(transition.changed).toBe(false);
    expect(transition.state.consecutiveFailures).toBe(1);
  });

  it("closes a half-open circuit after enough successful probes", () => {
    const halfOpen: CircuitBreakerState = {
      state: "half-open",
      consecutiveFailures: 2,
      consecutiveSuccesses: 0,
      openedAtMs: 0,
    };

    const transition = recordCircuitOutcome({
      state: halfOpen,
      outcomeClass: "success",
      nowMs: 1_000,
      policy: resolveCircuitBreakerPolicy({ failureThreshold: 2, successThreshold: 1 }),
    });

    expect(transition.changed).toBe(true);
    expect(transition.from).toBe("half-open");
    expect(transition.to).toBe("closed");
    expect(transition.state.consecutiveFailures).toBe(0);
  });

  it("keeps a half-open circuit open until the success threshold is reached", () => {
    const halfOpen: CircuitBreakerState = {
      state: "half-open",
      consecutiveFailures: 2,
      consecutiveSuccesses: 0,
      openedAtMs: 0,
    };

    const transition = recordCircuitOutcome({
      state: halfOpen,
      outcomeClass: "success",
      nowMs: 1_000,
      policy: resolveCircuitBreakerPolicy({ failureThreshold: 2, successThreshold: 2 }),
    });

    expect(transition.changed).toBe(false);
    expect(transition.state.state).toBe("half-open");
    expect(transition.state.consecutiveSuccesses).toBe(1);
  });

  it("reopens a half-open circuit when the probe fails", () => {
    const halfOpen: CircuitBreakerState = {
      state: "half-open",
      consecutiveFailures: 2,
      consecutiveSuccesses: 0,
      openedAtMs: 0,
    };

    const transition = recordCircuitOutcome({
      state: halfOpen,
      outcomeClass: "failure",
      nowMs: 2_000,
      policy: enabledPolicy,
    });

    expect(transition.changed).toBe(true);
    expect(transition.from).toBe("half-open");
    expect(transition.to).toBe("open");
    expect(transition.state.openedAtMs).toBe(2_000);
  });

  it("reopens a half-open circuit when the probe is ambiguous", () => {
    const halfOpen: CircuitBreakerState = {
      state: "half-open",
      consecutiveFailures: 2,
      consecutiveSuccesses: 0,
      openedAtMs: 0,
    };

    const transition = recordCircuitOutcome({
      state: halfOpen,
      outcomeClass: "neutral",
      nowMs: 3_000,
      policy: enabledPolicy,
    });

    expect(transition.changed).toBe(true);
    expect(transition.from).toBe("half-open");
    expect(transition.to).toBe("open");
  });
});

describe("permitsAttemptAt", () => {
  it("permits every attempt when the breaker is not part of the run", () => {
    const state: CircuitBreakerState = {
      state: "open",
      consecutiveFailures: 3,
      consecutiveSuccesses: 0,
      openedAtMs: 0,
    };

    expect(
      permitsAttemptAt({
        state,
        attemptAtMs: 0,
        policy: resolveCircuitBreakerPolicy(undefined),
      }),
    ).toEqual({ permitted: true, isProbe: false });
  });

  it("permits an attempt on a closed circuit", () => {
    expect(
      permitsAttemptAt({
        state: createCircuitBreakerState(),
        attemptAtMs: 0,
        policy: enabledPolicy,
      }),
    ).toEqual({ permitted: true, isProbe: false });
  });

  it("refuses an attempt on an open circuit before the cool-down elapsed", () => {
    const state: CircuitBreakerState = {
      state: "open",
      consecutiveFailures: 2,
      consecutiveSuccesses: 0,
      openedAtMs: 1_000,
    };

    expect(
      permitsAttemptAt({
        state,
        attemptAtMs: 1_500,
        policy: resolveCircuitBreakerPolicy({ failureThreshold: 2, recoveryTimeoutMs: 30_000 }),
      }),
    ).toEqual({ permitted: false, isProbe: false });
  });

  it("permits a recovery probe once the cool-down elapsed", () => {
    const state: CircuitBreakerState = {
      state: "open",
      consecutiveFailures: 2,
      consecutiveSuccesses: 0,
      openedAtMs: 1_000,
    };

    expect(
      permitsAttemptAt({
        state,
        attemptAtMs: 31_000,
        policy: resolveCircuitBreakerPolicy({ failureThreshold: 2, recoveryTimeoutMs: 30_000 }),
      }),
    ).toEqual({ permitted: true, isProbe: true });
  });

  it("refuses a second attempt while a probe is pending", () => {
    const state: CircuitBreakerState = {
      state: "half-open",
      consecutiveFailures: 2,
      consecutiveSuccesses: 0,
      openedAtMs: 1_000,
    };

    expect(
      permitsAttemptAt({
        state,
        attemptAtMs: 31_000,
        policy: resolveCircuitBreakerPolicy({ failureThreshold: 2, recoveryTimeoutMs: 30_000 }),
      }),
    ).toEqual({ permitted: false, isProbe: false });
  });
});

describe("beginProbeIfReady", () => {
  it("does nothing while the cool-down has not elapsed", () => {
    const state: CircuitBreakerState = {
      state: "open",
      consecutiveFailures: 2,
      consecutiveSuccesses: 0,
      openedAtMs: 1_000,
    };

    const transition = beginProbeIfReady({
      state,
      nowMs: 2_000,
      policy: resolveCircuitBreakerPolicy({ failureThreshold: 2, recoveryTimeoutMs: 30_000 }),
    });

    expect(transition.changed).toBe(false);
    expect(transition.state.state).toBe("open");
  });

  it("moves an open circuit to half-open once the cool-down elapsed", () => {
    const state: CircuitBreakerState = {
      state: "open",
      consecutiveFailures: 2,
      consecutiveSuccesses: 0,
      openedAtMs: 1_000,
    };

    const transition = beginProbeIfReady({
      state,
      nowMs: 31_000,
      policy: resolveCircuitBreakerPolicy({ failureThreshold: 2, recoveryTimeoutMs: 30_000 }),
    });

    expect(transition.changed).toBe(true);
    expect(transition.from).toBe("open");
    expect(transition.to).toBe("half-open");
    expect(transition.state.consecutiveSuccesses).toBe(0);
  });

  it("does nothing to a closed circuit", () => {
    const transition = beginProbeIfReady({
      state: createCircuitBreakerState(),
      nowMs: 0,
      policy: enabledPolicy,
    });

    expect(transition.changed).toBe(false);
    expect(transition.state.state).toBe("closed");
  });
});
