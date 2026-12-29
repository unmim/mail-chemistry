// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  getDeliveryState,
  getTerminalStatus,
  isFailoverSafe,
  isLostStatus,
} from "@/lib/simulation/delivery-state";
import type { AttemptOutcome, DeliveryState } from "@/lib/simulation/types";

describe("delivery state mapping", () => {
  it("maps a definitive rejection to a pre-acceptance rejection", () => {
    expect(getDeliveryState("rejected")).toBe("rejected-before-acceptance");
  });

  it("maps an unavailable provider to a pre-acceptance rejection", () => {
    expect(getDeliveryState("unavailable")).toBe("rejected-before-acceptance");
  });

  it("maps provider acceptance separately from confirmed delivery", () => {
    expect(getDeliveryState("accepted")).toBe("provider-accepted");
    expect(getDeliveryState("delivered")).toBe("delivery-confirmed");
  });

  it("maps a post-acceptance delivery failure to its own state", () => {
    expect(getDeliveryState("delivery-failed")).toBe("delivery-failed");
  });

  it("maps a timeout and an ambiguous response to an unknown outcome", () => {
    expect(getDeliveryState("timeout")).toBe("unknown");
    expect(getDeliveryState("ambiguous")).toBe("unknown");
  });
});

describe("failover safety", () => {
  const safeStates: DeliveryState[] = ["rejected-before-acceptance"];
  const unsafeStates: DeliveryState[] = [
    "provider-accepted",
    "delivery-confirmed",
    "delivery-failed",
    "unknown",
  ];

  it("permits failover only after a definitive pre-acceptance rejection", () => {
    for (const state of safeStates) {
      expect(isFailoverSafe(state)).toBe(true);
    }
  });

  it("blocks failover for every state at or after acceptance", () => {
    for (const state of unsafeStates) {
      expect(isFailoverSafe(state)).toBe(false);
    }
  });

  it("blocks failover for every outcome that is not a definitive rejection", () => {
    const outcomes: AttemptOutcome[] = [
      "rejected",
      "unavailable",
      "accepted",
      "delivered",
      "delivery-failed",
      "timeout",
      "ambiguous",
    ];

    const blocked = outcomes.filter((outcome) => isFailoverSafe(getDeliveryState(outcome)));
    expect(blocked).toEqual(["rejected", "unavailable"]);
  });
});

describe("terminal status", () => {
  it("gives each lifecycle state a distinct terminal status", () => {
    expect(getTerminalStatus("rejected-before-acceptance")).toBe("simulated-failure");
    expect(getTerminalStatus("provider-accepted")).toBe("simulated-provider-accepted");
    expect(getTerminalStatus("delivery-confirmed")).toBe("simulated-delivery-confirmed");
    expect(getTerminalStatus("delivery-failed")).toBe("simulated-delivery-failed");
    expect(getTerminalStatus("unknown")).toBe("simulated-ambiguous");
  });

  it("never reports acceptance as confirmed delivery", () => {
    expect(getTerminalStatus("provider-accepted")).not.toBe(
      getTerminalStatus("delivery-confirmed"),
    );
  });
});

describe("lost statuses", () => {
  it("reports a rejection, a delivery failure, and a route with no provider as lost", () => {
    expect(isLostStatus("simulated-failure")).toBe(true);
    expect(isLostStatus("simulated-delivery-failed")).toBe(true);
    expect(isLostStatus("no-eligible-providers")).toBe(true);
  });

  it("does not report a delivery, an acceptance, or an unknown result as lost", () => {
    expect(isLostStatus("simulated-delivery-confirmed")).toBe(false);
    expect(isLostStatus("simulated-provider-accepted")).toBe(false);
    expect(isLostStatus("simulated-ambiguous")).toBe(false);
  });
});
