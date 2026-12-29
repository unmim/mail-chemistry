// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { readFileSync } from "node:fs";
import path from "node:path";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Playground } from "@/features/playground/Playground";
import { PREFERENCES_STORAGE_KEY } from "@/lib/storage/preferences";
import { RUN_HISTORY_STORAGE_KEY } from "@/lib/storage/run-history";
import { CHALLENGE_PROGRESS_STORAGE_KEY } from "@/lib/storage/challenge-progress";
import { INCIDENT_CHALLENGES } from "@/lib/simulation/challenges";
import { challengeReplayKey } from "@/lib/simulation/challenge-run";
import { MAX_SCENARIO_FILE_BYTES, serializeScenarioFile } from "@/lib/simulation/scenario-file";
import { getSimulationScenario } from "@/lib/simulation/scenarios";
import { accessibleNameOf, headingLevels } from "../helpers/accessibility";
import HomePage from "@/app/page";

const SCENARIO_FIXTURE = readFileSync(
  path.resolve(import.meta.dirname, "../fixtures/documents/scenario-canonical.json"),
  "utf8",
);

function scenarioFile(raw: string = SCENARIO_FIXTURE, name = "canonical-fixture.json"): File {
  return new File([raw], name, { type: "application/json" });
}

/** The seed, the retry policy, and the circuit breaker live behind the advanced mode. */
function enableAdvancedControls(): void {
  fireEvent.click(screen.getByRole("checkbox", { name: "Show the advanced controls" }));
}

/** The enable toggle of a provider, by its accessible name in either state. */
function providerToggle(providerName: string): HTMLElement {
  return screen.getByRole("checkbox", {
    name: new RegExp(`^(?:Enabled|Disabled): ${providerName}$`),
  });
}

/** The glossary container that holds a term and its definition. */
function glossaryContainerOf(term: HTMLElement): HTMLElement {
  const container = term.closest(".glossary-term");
  if (!(container instanceof HTMLElement)) {
    throw new Error("The glossary term has no definition container.");
  }
  return container;
}

describe("Playground", () => {
  it("runs the primary-success scenario and shows a simulated result", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByRole("status")).toHaveTextContent("Simulated delivery confirmed");
    expect(within(result).getByText("1 attempt")).toBeInTheDocument();
    expect(within(result).getByText("Northstar Mail")).toBeInTheDocument();
  });

  it("shows the fallback attempt sequence for a definitive rejection", () => {
    render(<Playground />);

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "fallback-success" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("2 attempts")).toBeInTheDocument();
    expect(within(result).getByText("Northstar Mail")).toBeInTheDocument();
    expect(within(result).getByText("Beacon Send")).toBeInTheDocument();
    expect(within(result).getAllByText(/fallback to the next provider is safe/i)).toHaveLength(1);
  });

  it("distinguishes provider acceptance from confirmed delivery", () => {
    render(<Playground />);

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "primary-accepted" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByRole("status")).toHaveTextContent("Simulated provider accepted");
    expect(within(result).getByText("Provider accepted")).toBeInTheDocument();
    expect(within(result).queryByText("Delivery confirmed")).not.toBeInTheDocument();
  });

  it("changes provider priority with the move controls", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Move Beacon Send earlier" }));

    const providerList = screen.getByRole("list", { name: "Provider priority order" });
    const firstProvider = within(providerList).getAllByRole("listitem")[0];
    expect(firstProvider).toHaveTextContent("Beacon Send");
    expect(firstProvider).toHaveTextContent("Priority 1");
  });

  it("skips a disabled provider", () => {
    render(<Playground />);

    fireEvent.click(providerToggle("Northstar Mail"));
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).queryByText("Northstar Mail")).not.toBeInTheDocument();
    expect(within(result).getByText("Beacon Send")).toBeInTheDocument();
  });

  it("stops after one attempt when acceptance is ambiguous", () => {
    render(<Playground />);

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "primary-ambiguous" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("Simulated ambiguous outcome")).toBeInTheDocument();
    expect(within(result).getByText("1 attempt")).toBeInTheDocument();
    expect(within(result).getByRole("status")).toHaveTextContent(/duplicate delivery/i);
    expect(within(result).queryByText("Beacon Send")).not.toBeInTheDocument();
  });

  it("resets the scenario and clears the current result", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    expect(screen.getByRole("status")).toHaveTextContent("Simulated delivery confirmed");

    fireEvent.click(screen.getByRole("button", { name: "Reset playground" }));

    expect(screen.queryByText("Simulated delivery confirmed")).not.toBeInTheDocument();
    expect(screen.getByText(/Run a scenario to see/)).toBeInTheDocument();
  });

  it("explains the privacy boundary of scenario files", () => {
    render(<Playground />);

    expect(screen.getByRole("heading", { name: "Scenario files" })).toBeVisible();
    expect(screen.getByText(/Scenario files stay in this browser/)).toHaveTextContent(
      /never a recipient, a message body, or a credential/,
    );
    expect(screen.getByText(/Scenario files stay in this browser/)).toHaveTextContent(
      /never contacts a server or provider/,
    );
  });

  it("imports a scenario file, runs it, and keeps it out of storage", async () => {
    render(<Playground />);
    await waitFor(() =>
      expect(window.localStorage.getItem(PREFERENCES_STORAGE_KEY)).not.toBeNull(),
    );

    fireEvent.change(screen.getByLabelText("Import scenario file"), {
      target: { files: [scenarioFile()] },
    });

    await waitFor(() =>
      expect(screen.getByLabelText("Simulated scenario")).toHaveValue("__imported-scenario__"),
    );
    expect(screen.getByLabelText("Simulated scenario")).toHaveTextContent(
      "Canonical fixture scenario (imported)",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      'Imported the scenario "Canonical fixture scenario"',
    );
    const stored = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    expect(stored).not.toBeNull();
    expect(stored).not.toContain("canonical-fixture");

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByRole("status")).toHaveTextContent("Simulated");
    expect(within(result).getByText("1 attempt")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Run name"), {
      target: { value: "imported run" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Keep this run" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "imported scenario is not stored in this browser",
    );
    expect(screen.queryByRole("list", { name: "Kept runs" })).not.toBeInTheDocument();
  });

  it("rejects malformed, future-version, and oversized scenario files without changing anything", async () => {
    render(<Playground />);
    const select = screen.getByLabelText("Simulated scenario");
    const input = screen.getByLabelText("Import scenario file");
    fireEvent.change(select, { target: { value: "fallback-success" } });

    fireEvent.change(input, { target: { files: [scenarioFile("{ not json")] } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("not valid JSON"));
    expect(select).toHaveValue("fallback-success");

    const duplicate = scenarioFile(
      SCENARIO_FIXTURE.replace(
        '"formatVersion": "1.0.0",',
        '"formatVersion": "9.0.0",\n  "formatVersion": "1.0.0",',
      ),
    );
    fireEvent.change(input, { target: { files: [duplicate] } });
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent('more than one "formatVersion" field'),
    );
    expect(select).toHaveValue("fallback-success");

    const future = scenarioFile(
      SCENARIO_FIXTURE.replace('"formatVersion": "1.0.0"', '"formatVersion": "9.0.0"'),
    );
    fireEvent.change(input, { target: { files: [future] } });
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("format version 9.0.0"),
    );
    expect(select).toHaveValue("fallback-success");

    const oversized = new File(["x".repeat(MAX_SCENARIO_FILE_BYTES + 1)], "oversized.json", {
      type: "application/json",
    });
    fireEvent.change(input, { target: { files: [oversized] } });
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("scenario file is too large"),
    );
    expect(select).toHaveValue("fallback-success");
    expect(screen.queryByText(/\(imported\)/)).not.toBeInTheDocument();
  });

  it("ignores a cancelled file choice and reports an unreadable file", async () => {
    render(<Playground />);
    const input = screen.getByLabelText("Import scenario file");

    fireEvent.change(input, { target: { files: [] } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Simulated scenario")).toHaveValue("primary-success");

    const unreadable = scenarioFile();
    Object.defineProperty(unreadable, "text", {
      value: () => Promise.reject(new Error("read failed")),
    });
    fireEvent.change(input, { target: { files: [unreadable] } });

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("could not be read"));
    expect(screen.getByLabelText("Simulated scenario")).toHaveValue("primary-success");
  });

  it("drops an imported scenario on reset, clear, and challenge start", async () => {
    render(<Playground />);
    const input = screen.getByLabelText("Import scenario file");

    fireEvent.change(input, { target: { files: [scenarioFile()] } });
    await waitFor(() =>
      expect(screen.getByLabelText("Simulated scenario")).toHaveValue("__imported-scenario__"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Reset playground" }));
    expect(screen.getByLabelText("Simulated scenario")).toHaveValue("primary-success");
    expect(screen.getByLabelText("Simulated scenario")).not.toHaveTextContent("(imported)");

    fireEvent.change(input, { target: { files: [scenarioFile()] } });
    await waitFor(() =>
      expect(screen.getByLabelText("Simulated scenario")).toHaveValue("__imported-scenario__"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear local data" }));
    expect(screen.getByLabelText("Simulated scenario")).toHaveValue("primary-success");

    fireEvent.change(input, { target: { files: [scenarioFile()] } });
    await waitFor(() =>
      expect(screen.getByLabelText("Simulated scenario")).toHaveValue("__imported-scenario__"),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );
    expect(screen.getByLabelText("Simulated scenario")).toBeDisabled();
    expect(screen.getByLabelText("Simulated scenario")).not.toHaveTextContent("(imported)");
    expect(screen.getByLabelText("Import scenario file")).toBeDisabled();
  });

  it("exports the active scenario as a canonical scenario file", async () => {
    const captured: { blob: Blob | null; download: string; revoked: string[] } = {
      blob: null,
      download: "",
      revoked: [],
    };
    const createDescriptor = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
    const revokeDescriptor = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      captured.download = this.download;
    });
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: (blob: Blob) => {
        captured.blob = blob;
        return "blob:scenario-file";
      },
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: (url: string) => {
        captured.revoked.push(url);
      },
    });

    try {
      render(<Playground />);
      fireEvent.change(screen.getByLabelText("Simulated scenario"), {
        target: { value: "fallback-success" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Export scenario file" }));

      expect(screen.getByRole("status")).toHaveTextContent(
        'Exported "First provider rejects, second confirms delivery"',
      );
      expect(captured.download).toBe("fallback-success.mail-chemistry.scenario.json");
      expect(captured.revoked).toEqual(["blob:scenario-file"]);
      if (!captured.blob) {
        throw new Error("The export did not create a blob.");
      }
      const scenario = getSimulationScenario("fallback-success");
      if (!scenario) {
        throw new Error("The fallback scenario is missing.");
      }
      expect(await captured.blob.text()).toBe(serializeScenarioFile(scenario));
    } finally {
      clickSpy.mockRestore();
      if (createDescriptor) {
        Object.defineProperty(URL, "createObjectURL", createDescriptor);
      } else {
        Reflect.deleteProperty(URL, "createObjectURL");
      }
      if (revokeDescriptor) {
        Object.defineProperty(URL, "revokeObjectURL", revokeDescriptor);
      } else {
        Reflect.deleteProperty(URL, "revokeObjectURL");
      }
    }
  });

  it("clears only Mail-Chemistry's local preferences", async () => {
    window.localStorage.setItem("unrelated", "keep");
    render(<Playground />);

    await waitFor(() =>
      expect(window.localStorage.getItem(PREFERENCES_STORAGE_KEY)).not.toBeNull(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear local data" }));

    await waitFor(() => expect(window.localStorage.getItem(PREFERENCES_STORAGE_KEY)).toBeNull());
    expect(window.localStorage.getItem("unrelated")).toBe("keep");
  });

  it("restores the stored retry and circuit-breaker preferences", async () => {
    window.localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        scenarioId: "fallback-success",
        seed: 7,
        retryLimit: 2,
        retryBackoffMs: 750,
        retryJitterMs: 125,
        retryAmbiguousWithIdempotency: true,
        circuitBreakerEnabled: true,
        circuitFailureThreshold: 2,
        circuitRecoveryTimeoutMs: 1_500,
        circuitSuccessThreshold: 2,
        advancedMode: true,
        providers: [
          { id: "northstar", enabled: true, priority: 1 },
          { id: "beacon", enabled: false, priority: 2 },
          { id: "cobalt", enabled: true, priority: 3 },
        ],
      }),
    );

    render(<Playground />);

    await waitFor(() => expect(screen.getByLabelText("Simulation seed")).toHaveValue(7));
    expect(screen.getByLabelText("Retry limit")).toHaveValue(2);
    expect(screen.getByLabelText("Retry backoff (ms)")).toHaveValue(750);
    expect(screen.getByLabelText("Retry jitter (ms)")).toHaveValue(125);
    expect(
      screen.getByRole("checkbox", {
        name: "Allow an idempotency-protected retry after an ambiguous result",
      }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Enable the simulated circuit breaker" }),
    ).toBeChecked();
    expect(screen.getByLabelText("Failure threshold")).toHaveValue(2);
    expect(screen.getByLabelText("Recovery timeout (ms)")).toHaveValue(1_500);
    expect(screen.getByLabelText("Success threshold")).toHaveValue(2);
  });

  it("shows the seed and the versions used by a run", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("Run seed")).toBeInTheDocument();
    expect(within(result).getByText("Engine version")).toBeInTheDocument();
    expect(within(result).getByText("Scenario version")).toBeInTheDocument();
  });

  it("reproduces a different seeded outcome when the seed changes", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "primary-flaky" },
    });

    fireEvent.change(screen.getByLabelText("Simulation seed"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    expect(screen.getByRole("status")).toHaveTextContent("Simulated delivery confirmed");

    fireEvent.change(screen.getByLabelText("Simulation seed"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    expect(screen.getByRole("status")).toHaveTextContent("Simulated ambiguous outcome");
  });

  it("refuses to run with a seed that is not a number", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Simulation seed"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByRole("alert")).toHaveTextContent(/simulation seed/i);
    expect(screen.getByText(/Run a scenario to see/)).toBeInTheDocument();
  });

  it("shows the failure category and the response time of a provider behavior run", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "provider-behavior" },
    });
    fireEvent.change(screen.getByLabelText("Simulation seed"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    const attemptList = within(result).getByRole("list", {
      name: "Simulated provider attempt history",
    });
    const firstAttempt = within(attemptList).getAllByRole("listitem")[0];

    expect(within(result).getByText("Failure category")).toBeInTheDocument();
    expect(firstAttempt).toHaveTextContent("No failure");
    expect(firstAttempt).toHaveTextContent("Simulated response time");
    expect(firstAttempt).toHaveTextContent("153 ms");
  });

  it("shows the total simulated latency of a run", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "provider-behavior" },
    });
    fireEvent.change(screen.getByLabelText("Simulation seed"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    const latencyDetail = within(result).getByText("Total simulated latency").closest("div");

    expect(latencyDetail).toHaveTextContent("153 ms");
  });

  it("stops the route when the provider behavior leaves acceptance unknown", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "provider-behavior" },
    });
    fireEvent.change(screen.getByLabelText("Simulation seed"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("Simulated ambiguous outcome")).toBeInTheDocument();
    expect(within(result).getByText("1 attempt")).toBeInTheDocument();
    expect(within(result).queryByText("Beacon Send")).not.toBeInTheDocument();
  });

  it("retries the primary provider when a retry limit is set", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "fallback-success" },
    });
    fireEvent.change(screen.getByLabelText("Retry limit"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Retry backoff (ms)"), { target: { value: "500" } });
    fireEvent.change(screen.getByLabelText("Retry jitter (ms)"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    const attemptList = within(result).getByRole("list", {
      name: "Simulated provider attempt history",
    });
    const attempts = within(attemptList).getAllByRole("listitem");

    expect(attempts).toHaveLength(3);
    expect(attempts[0]).toHaveTextContent("Northstar Mail");
    expect(attempts[1]).toHaveTextContent("Northstar Mail");
    expect(attempts[2]).toHaveTextContent("Beacon Send");
    expect(attempts[1]).toHaveTextContent("Provider attempt");
    expect(attempts[1]).toHaveTextContent("after a 500 ms backoff");
  });

  it("does not retry an ambiguous result without the idempotency option", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "primary-timeout" },
    });
    fireEvent.change(screen.getByLabelText("Retry limit"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("1 attempt")).toBeInTheDocument();
    expect(within(result).getByText("Simulated ambiguous outcome")).toBeInTheDocument();
  });

  it("retries an ambiguous result when the idempotency option is enabled", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "primary-timeout" },
    });
    fireEvent.change(screen.getByLabelText("Retry limit"), { target: { value: "2" } });
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Allow an idempotency-protected retry after an ambiguous result",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    const attemptList = within(result).getByRole("list", {
      name: "Simulated provider attempt history",
    });

    expect(within(attemptList).getAllByRole("listitem")).toHaveLength(3);
    expect(attemptList).toHaveTextContent("Protected by the provider's idempotency key");
  });

  it("refuses to run with a retry limit that is not a number", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Retry limit"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByRole("alert")).toHaveTextContent(/retry limit/i);
    expect(screen.getByText(/Run a scenario to see/)).toBeInTheDocument();
  });

  it("keeps the circuit breaker out of a run by default", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("Disabled")).toBeInTheDocument();
    expect(within(result).queryByText("Circuit states")).not.toBeInTheDocument();
  });

  it("opens the circuit and stops retrying a provider when the breaker is enabled", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "fallback-success" },
    });
    fireEvent.change(screen.getByLabelText("Retry limit"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Retry backoff (ms)"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Retry jitter (ms)"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Enable the simulated circuit breaker" }));
    fireEvent.change(screen.getByLabelText("Failure threshold"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Recovery timeout (ms)"), {
      target: { value: "60000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("Enabled")).toBeInTheDocument();
    expect(within(result).getByText("Circuit states")).toBeInTheDocument();
    expect(within(result).getAllByText("Open")).toHaveLength(1);
    expect(within(result).getByText(/the circuit for Northstar Mail opened/i)).toBeInTheDocument();
  });

  it("refuses to run with a circuit failure threshold that is not a number", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Failure threshold"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByRole("alert")).toHaveTextContent(/circuit failure threshold/i);
  });

  it("shows the whole route in the map before a run", () => {
    render(<Playground />);

    const map = screen.getByRole("region", { name: "Simulated route map" });
    const route = within(map).getByRole("list", { name: "Simulated provider route" });
    const nodes = within(route).getAllByRole("listitem");

    expect(nodes).toHaveLength(3);
    expect(nodes[0]).toHaveTextContent("Northstar Mail");
    expect(nodes[0]).toHaveTextContent("Not run yet");
  });

  it("marks the health of each provider after a run", () => {
    render(<Playground />);

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "fallback-success" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const map = screen.getByRole("region", { name: "Simulated route map" });
    const route = within(map).getByRole("list", { name: "Simulated provider route" });
    const nodes = within(route).getAllByRole("listitem");

    expect(nodes[0]).toHaveTextContent("Simulated failure");
    expect(nodes[1]).toHaveTextContent("Simulated delivery confirmed");
    expect(nodes[2]).toHaveTextContent("Not reached");
  });

  it("marks a disabled provider as skipped in the map", () => {
    render(<Playground />);

    fireEvent.click(providerToggle("Northstar Mail"));
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const map = screen.getByRole("region", { name: "Simulated route map" });
    const route = within(map).getByRole("list", { name: "Simulated provider route" });
    const nodes = within(route).getAllByRole("listitem");

    expect(nodes[0]).toHaveTextContent("Skipped (disabled)");
  });

  it("shows the message flow of a run in the engine's order", () => {
    render(<Playground />);

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "fallback-success" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const flow = screen.getByRole("region", { name: "Simulated message flow" });
    const timeline = within(flow).getByRole("list", { name: "Simulated message flow" });
    const entries = within(timeline).getAllByRole("listitem");

    expect(entries[0]).toHaveTextContent("Run started");
    expect(entries.at(-1)).toHaveTextContent("Run finished");
    expect(entries.at(-1)).toHaveTextContent("Simulated delivery confirmed");
  });

  it("shows the flow of an ambiguous run as a stopped route", () => {
    render(<Playground />);

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "primary-ambiguous" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const flow = screen.getByRole("region", { name: "Simulated message flow" });
    const timeline = within(flow).getByRole("list", { name: "Simulated message flow" });

    expect(timeline).toHaveTextContent("The route stopped");
    expect(timeline).toHaveTextContent("Simulated ambiguous outcome");
  });

  it("asks for a run before showing a message flow", () => {
    render(<Playground />);

    const flow = screen.getByRole("region", { name: "Simulated message flow" });

    expect(flow).toHaveTextContent(/Run the simulation to follow the message/);
    expect(within(flow).queryByRole("list")).not.toBeInTheDocument();
  });

  it("keeps the advanced controls hidden until they are asked for", () => {
    render(<Playground />);

    expect(screen.queryByLabelText("Simulation seed")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Retry limit")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Failure threshold")).not.toBeInTheDocument();

    enableAdvancedControls();

    expect(screen.getByLabelText("Simulation seed")).toBeInTheDocument();
    expect(screen.getByLabelText("Retry limit")).toBeInTheDocument();
    expect(screen.getByLabelText("Failure threshold")).toBeInTheDocument();
  });

  it("remembers that the advanced controls were asked for", async () => {
    render(<Playground />);

    enableAdvancedControls();

    await waitFor(() => {
      const stored = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored ?? "{}").advancedMode).toBe(true);
    });
  });

  it("loads a beginner starting point with its route, scenario, and seed", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Load the starting point: The first provider is down" }),
    );

    expect(screen.getByLabelText("Simulated scenario")).toHaveValue("fallback-success");
    expect(screen.getByText(/Loaded the starting point/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("2 attempts")).toBeInTheDocument();
    expect(within(result).getByText("Beacon Send")).toBeInTheDocument();
  });

  it("marks the loaded starting point as loaded", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Load the starting point: Nobody knows what happened" }),
    );

    expect(
      screen.getByRole("button", { name: "Load the starting point: Nobody knows what happened" }),
    ).toHaveTextContent("Loaded");
  });

  it("replaces a manually changed route when a starting point is loaded", () => {
    render(<Playground />);

    fireEvent.click(providerToggle("Northstar Mail"));
    fireEvent.click(
      screen.getByRole("button", { name: "Load the starting point: A message that goes out" }),
    );

    const providerList = screen.getByRole("list", { name: "Provider priority order" });
    const firstProvider = within(providerList).getAllByRole("listitem")[0];

    expect(firstProvider).toHaveTextContent("Northstar Mail");
    expect(providerToggle("Northstar Mail")).toBeChecked();
  });

  it("keeps the provider profile editor hidden until the advanced mode is on", () => {
    render(<Playground />);

    expect(
      screen.queryByRole("region", { name: "Simulated provider profiles" }),
    ).not.toBeInTheDocument();

    enableAdvancedControls();

    expect(screen.getByRole("region", { name: "Simulated provider profiles" })).toBeInTheDocument();
  });

  it("applies an edited provider profile to the route", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Northstar Mail reachability percent"), {
      target: { value: "50" },
    });

    const providerList = screen.getByRole("list", { name: "Provider priority order" });
    const firstProvider = within(providerList).getAllByRole("listitem")[0];

    expect(firstProvider).toHaveTextContent("50% reachable");
    expect(firstProvider).toHaveTextContent("Custom profile");
  });

  it("keeps the last usable profile when the typed value cannot be used", () => {
    render(<Playground />);
    enableAdvancedControls();

    const reachability = screen.getByLabelText("Northstar Mail reachability percent");
    fireEvent.change(reachability, { target: { value: "50" } });
    fireEvent.change(reachability, { target: { value: "500" } });

    expect(screen.getByText(/Northstar Mail: .*availability/)).toBeInTheDocument();

    const providerList = screen.getByRole("list", { name: "Provider priority order" });
    const firstProvider = within(providerList).getAllByRole("listitem")[0];

    expect(firstProvider).toHaveTextContent("50% reachable");
  });

  it("puts an edited profile back the way the catalog describes it", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Northstar Mail reachability percent"), {
      target: { value: "50" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Reset Northstar Mail to the catalog profile" }),
    );

    const providerList = screen.getByRole("list", { name: "Provider priority order" });
    const firstProvider = within(providerList).getAllByRole("listitem")[0];

    expect(firstProvider).toHaveTextContent("97% reachable");
    expect(firstProvider).not.toHaveTextContent("Custom profile");
  });

  it("stores an edited provider profile in the local preferences", async () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Northstar Mail reachability percent"), {
      target: { value: "50" },
    });

    await waitFor(() => {
      const stored = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
      expect(stored).not.toBeNull();
      const providers = JSON.parse(stored ?? "{}").providers ?? [];
      const northstar = providers.find((provider: { id: string }) => provider.id === "northstar");
      expect(northstar?.behavior?.availability).toBeCloseTo(0.5);
    });
  });

  it("runs a behavior-resolved scenario with the edited profile", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "provider-behavior" },
    });
    fireEvent.change(screen.getByLabelText("Northstar Mail reachability percent"), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    const attemptList = within(result).getByRole("list", {
      name: "Simulated provider attempt history",
    });
    const firstAttempt = within(attemptList).getAllByRole("listitem")[0];

    expect(firstAttempt).toHaveTextContent("Simulated unavailable");
    expect(within(result).getByText("Beacon Send")).toBeInTheDocument();
  });

  it("says that a pinned scenario does not use the edited profile", () => {
    render(<Playground />);
    enableAdvancedControls();

    expect(screen.getByText(/pins every outcome/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "provider-behavior" },
    });

    expect(screen.getByText(/resolves its outcomes from these profiles/)).toBeInTheDocument();
  });

  it("keeps a run under a name", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    fireEvent.change(screen.getByLabelText("Run name"), {
      target: { value: "baseline route" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Keep this run" }));

    const history = screen.getByRole("list", { name: "Kept runs" });
    expect(within(history).getByText("baseline route")).toBeInTheDocument();
    expect(within(history).getByText(/seed 1/)).toBeInTheDocument();
    expect(screen.getByText(/Kept the run "baseline route"/)).toBeInTheDocument();
  });

  it("refuses to keep a run without a name", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep this run" }));

    expect(screen.getByRole("alert")).toHaveTextContent(/name/i);
    expect(screen.queryByRole("list", { name: "Kept runs" })).not.toBeInTheDocument();
  });

  it("keeps the name in the field when the run could not be kept", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    fireEvent.change(screen.getByLabelText("Run name"), {
      target: { value: "   " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Keep this run" }));

    expect(screen.getByRole("alert")).toHaveTextContent(/name/i);
    expect(screen.getByLabelText("Run name")).toHaveValue("   ");
    expect(screen.queryByRole("list", { name: "Kept runs" })).not.toBeInTheDocument();
  });

  it("stores a kept run in the browser", async () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    fireEvent.change(screen.getByLabelText("Run name"), {
      target: { value: "baseline route" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Keep this run" }));

    await waitFor(() => {
      const stored = window.localStorage.getItem(RUN_HISTORY_STORAGE_KEY);
      expect(stored).not.toBeNull();
      const history = JSON.parse(stored ?? "{}");
      expect(history.history?.runs?.[0]?.name).toBe("baseline route");
    });
  });

  it("replays a kept run and reproduces the same outcome", () => {
    render(<Playground />);

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "fallback-success" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    fireEvent.change(screen.getByLabelText("Run name"), {
      target: { value: "baseline route" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Keep this run" }));

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "primary-success" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Replay baseline route" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("2 attempts")).toBeInTheDocument();
    expect(within(result).getByText("Beacon Send")).toBeInTheDocument();
    expect(screen.getByText(/reproduced the same simulated outcome/)).toBeInTheDocument();
  });

  it("compares two kept runs side by side", () => {
    render(<Playground />);

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "fallback-success" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    fireEvent.change(screen.getByLabelText("Run name"), { target: { value: "with fallback" } });
    fireEvent.click(screen.getByRole("button", { name: "Keep this run" }));

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "primary-success" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    fireEvent.change(screen.getByLabelText("Run name"), { target: { value: "without fallback" } });
    fireEvent.click(screen.getByRole("button", { name: "Keep this run" }));

    fireEvent.click(screen.getByRole("checkbox", { name: "Compare with fallback" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Compare without fallback" }));

    const comparison = screen.getByRole("region", { name: /Comparing with fallback/ });
    expect(within(comparison).getByText("Scenario")).toBeInTheDocument();
    expect(within(comparison).getByText(/differ in/)).toBeInTheDocument();
    expect(
      within(comparison).getAllByText("First provider rejects, second confirms delivery"),
    ).toHaveLength(1);
  });

  it("removes a kept run", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    fireEvent.change(screen.getByLabelText("Run name"), {
      target: { value: "baseline route" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Keep this run" }));

    fireEvent.click(screen.getByRole("button", { name: "Remove baseline route" }));

    expect(screen.queryByRole("list", { name: "Kept runs" })).not.toBeInTheDocument();
    expect(screen.getByText("No run has been kept yet.")).toBeInTheDocument();
  });

  it("discloses that kept runs are same-origin browser data and clears them all", async () => {
    render(<Playground />);

    expect(
      screen.getByText(/live only in this browser's same-origin local storage/),
    ).toBeInTheDocument();
    expect(screen.getByText(/never a recipient, a message, or a credential/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    fireEvent.change(screen.getByLabelText("Run name"), {
      target: { value: "baseline route" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Keep this run" }));

    await waitFor(() =>
      expect(window.localStorage.getItem(RUN_HISTORY_STORAGE_KEY)).not.toBeNull(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear all kept runs" }));

    expect(screen.queryByRole("list", { name: "Kept runs" })).not.toBeInTheDocument();
    await waitFor(() => expect(window.localStorage.getItem(RUN_HISTORY_STORAGE_KEY)).toBeNull());
  });

  it("clears the kept runs with the local data", async () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    fireEvent.change(screen.getByLabelText("Run name"), {
      target: { value: "baseline route" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Keep this run" }));

    await waitFor(() =>
      expect(window.localStorage.getItem(RUN_HISTORY_STORAGE_KEY)).not.toBeNull(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear local data" }));

    await waitFor(() => expect(window.localStorage.getItem(RUN_HISTORY_STORAGE_KEY)).toBeNull());
    expect(screen.getByText("No run has been kept yet.")).toBeInTheDocument();
  });

  it("keeps a glossary definition hidden until the term is opened", () => {
    render(<Playground />);

    const term = screen.getByRole("button", { name: /^failover decision/ });
    expect(term).toHaveAttribute("aria-expanded", "false");
    expect(
      within(glossaryContainerOf(term)).getByText(/Moving from one service to another/),
    ).not.toBeVisible();

    fireEvent.click(term);

    expect(term).toHaveAttribute("aria-expanded", "true");
    expect(
      within(glossaryContainerOf(term)).getByText(/Moving from one service to another/),
    ).toBeVisible();
  });

  it("closes a glossary definition when the term is opened again", () => {
    render(<Playground />);

    const term = screen.getByRole("button", { name: /^failover decision/ });

    fireEvent.click(term);
    fireEvent.click(term);

    expect(term).toHaveAttribute("aria-expanded", "false");
    expect(
      within(glossaryContainerOf(term)).getByText(/Moving from one service to another/),
    ).not.toBeVisible();
  });

  it("explains the advanced controls in place", () => {
    render(<Playground />);

    const help = screen.getByText(/The advanced controls let you set the/);

    expect(within(help).getByRole("button", { name: /^seed/ })).toBeInTheDocument();
    expect(within(help).getByRole("button", { name: /^retry policy/ })).toBeInTheDocument();
    expect(within(help).getByRole("button", { name: /^circuit breaker/ })).toBeInTheDocument();
  });

  it("explains the route in place", () => {
    render(<Playground />);

    const help = screen.getByText(/Lower/);

    expect(within(help).getByRole("button", { name: /^priority/ })).toBeInTheDocument();
    expect(within(help).getByRole("button", { name: /^fallback provider/ })).toBeInTheDocument();
  });

  it("explains the retry policy and the idempotency key", () => {
    render(<Playground />);
    enableAdvancedControls();

    const help = screen.getByText(/only repeats the same provider/);

    expect(within(help).getByRole("button", { name: /^retry/ })).toBeInTheDocument();
    expect(within(help).getByRole("button", { name: /^idempotency keys/ })).toBeInTheDocument();
  });

  it("explains the provider profile terms", () => {
    render(<Playground />);
    enableAdvancedControls();

    const help = screen.getByText(/A profile describes how Northstar Mail behaves/);

    for (const term of [
      "reachability",
      "delivery confirmation rate",
      "latency",
      "rate limit",
      "quota",
      "failure mix",
    ]) {
      expect(
        within(help).getByRole("button", { name: new RegExp(`^${term}`) }),
      ).toBeInTheDocument();
    }
  });

  it("explains the delivery state of an attempt in place", () => {
    render(<Playground />);

    fireEvent.change(screen.getByLabelText("Simulated scenario"), {
      target: { value: "primary-accepted" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    const term = within(result).getByRole("button", { name: /^Provider accepted/ });

    fireEvent.click(term);

    expect(within(result).getByText(/Acceptance stops the route/)).toBeVisible();
  });
});

describe("the Incident Room", () => {
  it("offers the primary-outage challenge", () => {
    render(<Playground />);

    expect(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    ).toBeInTheDocument();
  });

  it("shows the objective and the rules when a challenge starts", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );

    const incidentRoom = screen.getByRole("group", { name: "Incident Room" });
    expect(
      within(incidentRoom).getByText(/so the route may safely move to the next provider/),
    ).toBeInTheDocument();
    expect(
      within(incidentRoom).getByText(
        "The route only moves to the next provider after a definitive, non-delivering outcome.",
      ),
    ).toBeInTheDocument();
  });

  it("fixes the scenario while a challenge is running", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );

    expect(screen.getByLabelText("Simulated scenario")).toBeDisabled();
  });

  it("hides the controls the challenge does not allow", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );

    expect(screen.queryByLabelText("Simulation seed")).not.toBeInTheDocument();
    expect(screen.queryByText("Retry policy")).not.toBeInTheDocument();
    expect(screen.queryByText("Circuit breaker")).not.toBeInTheDocument();
  });

  it("scores the expected outcome after the route falls back safely", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("The expected outcome")).toBeInTheDocument();
    expect(screen.getByText("100 of 100 points")).toBeInTheDocument();
    expect(screen.getByText(/Northstar Mail was unreachable/)).toBeInTheDocument();
  });

  it("shows the primary failing and the fallback confirming in the result", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("2 attempts")).toBeInTheDocument();
    expect(within(result).getByText("Northstar Mail")).toBeInTheDocument();
    expect(within(result).getByText("Beacon Send")).toBeInTheDocument();
  });

  it("scores a route that bypassed the primary as an acceptable outcome", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );
    fireEvent.click(providerToggle("Northstar Mail"));
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("An acceptable outcome")).toBeInTheDocument();
    expect(screen.getByText("50 of 100 points")).toBeInTheDocument();
  });

  it("awards no points when the message never gets out", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );
    fireEvent.click(providerToggle("Beacon Send"));
    fireEvent.click(providerToggle("Cobalt Relay"));
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("No points")).toBeInTheDocument();
    expect(
      screen.getByText(/did not reach an outcome the challenge describes/),
    ).toBeInTheDocument();
  });

  it("shows the challenge's own provider profiles as custom profiles", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );

    const providerList = screen.getByRole("list", { name: "Provider priority order" });
    const firstProvider = within(providerList).getAllByRole("listitem")[0];

    expect(firstProvider).toHaveTextContent("0% reachable");
    expect(firstProvider).toHaveTextContent("Custom profile");
  });

  it("shows the trade-off and the hints of a challenge", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );

    expect(screen.getByText("The trade-off")).toBeInTheDocument();
    expect(screen.getByText(/lets the outage show itself/)).toBeInTheDocument();
    expect(screen.getByText("Hints (2)")).toBeInTheDocument();
  });

  it("keeps the route controls usable while a challenge allows them", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );

    expect(providerToggle("Northstar Mail")).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Northstar Mail earlier" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Beacon Send earlier" })).not.toBeDisabled();
  });

  it("leaves the challenge without changing the route", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Leave this challenge" }));

    expect(screen.getByLabelText("Simulated scenario")).not.toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    ).toBeInTheDocument();
  });
});

describe("the throttling challenge", () => {
  /** Starts the throttling challenge. */
  function startThrottleChallenge(): void {
    fireEvent.click(
      screen.getByRole("button", {
        name: "Start the challenge: The primary provider is throttling",
      }),
    );
  }

  it("offers the throttling challenge", () => {
    render(<Playground />);

    expect(
      screen.getByRole("button", {
        name: "Start the challenge: The primary provider is throttling",
      }),
    ).toBeInTheDocument();
  });

  it("shows the objective and the rules when the challenge starts", () => {
    render(<Playground />);

    startThrottleChallenge();

    const incidentRoom = screen.getByRole("group", { name: "Incident Room" });
    expect(within(incidentRoom).getByText(/A throttle is a clear answer/)).toBeInTheDocument();
    expect(
      within(incidentRoom).getByText(
        "A provider that throttles a request refused it before accepting the message, so the route may safely move on.",
      ),
    ).toBeInTheDocument();
  });

  it("reveals the advanced controls the challenge allows", () => {
    render(<Playground />);

    startThrottleChallenge();

    expect(screen.queryByLabelText("Simulation seed")).not.toBeInTheDocument();
    expect(screen.getByText("Retry policy")).toBeInTheDocument();
    expect(screen.queryByText("Circuit breaker")).not.toBeInTheDocument();
  });

  it("applies the challenge's own policies", () => {
    render(<Playground />);

    startThrottleChallenge();

    expect(screen.getByLabelText("Retry limit")).toHaveValue(0);
    expect(screen.getByLabelText("Retry backoff (ms)")).toHaveValue(0);
  });

  it("scores the expected outcome after the route fails over from the throttle", () => {
    render(<Playground />);

    startThrottleChallenge();
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("The expected outcome")).toBeInTheDocument();
    expect(screen.getByText("100 of 100 points")).toBeInTheDocument();
    expect(screen.getByText(/Northstar Mail throttled the request/)).toBeInTheDocument();
  });

  it("shows the throttle as a refusal before acceptance", () => {
    render(<Playground />);

    startThrottleChallenge();
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("2 attempts")).toBeInTheDocument();
    expect(within(result).getByText("Rate limited")).toBeInTheDocument();
    expect(
      within(result).getByText("Simulated provider rate limit rejected the request."),
    ).toBeInTheDocument();
  });

  it("scores a run that retried the throttling provider as an acceptable outcome", () => {
    render(<Playground />);

    startThrottleChallenge();
    fireEvent.change(screen.getByLabelText("Retry limit"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("An acceptable outcome")).toBeInTheDocument();
    expect(screen.getByText("50 of 100 points")).toBeInTheDocument();
    expect(screen.getByText(/the second attempt bought nothing/)).toBeInTheDocument();
  });

  it("scores a route that bypassed the throttling provider as an acceptable outcome", () => {
    render(<Playground />);

    startThrottleChallenge();
    fireEvent.click(providerToggle("Northstar Mail"));
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("An acceptable outcome")).toBeInTheDocument();
    expect(screen.getByText("50 of 100 points")).toBeInTheDocument();
  });

  it("scores a long retry schedule as the same acceptable outcome", () => {
    render(<Playground />);

    startThrottleChallenge();
    fireEvent.change(screen.getByLabelText("Retry limit"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Retry backoff (ms)"), {
      target: { value: "300000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("An acceptable outcome")).toBeInTheDocument();
    expect(screen.getByText("50 of 100 points")).toBeInTheDocument();
  });

  it("awards no points when the message never gets out", () => {
    render(<Playground />);

    startThrottleChallenge();
    fireEvent.click(providerToggle("Beacon Send"));
    fireEvent.click(providerToggle("Cobalt Relay"));
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("No points")).toBeInTheDocument();
  });
});

describe("the timeout challenge", () => {
  /** Starts the timeout challenge. */
  function startTimeoutChallenge(): void {
    fireEvent.click(
      screen.getByRole("button", {
        name: "Start the challenge: The primary provider times out",
      }),
    );
  }

  it("offers the timeout challenge", () => {
    render(<Playground />);

    expect(
      screen.getByRole("button", {
        name: "Start the challenge: The primary provider times out",
      }),
    ).toBeInTheDocument();
  });

  it("shows the objective and the rules when the challenge starts", () => {
    render(<Playground />);

    startTimeoutChallenge();

    const incidentRoom = screen.getByRole("group", { name: "Incident Room" });
    expect(
      within(incidentRoom).getByText(/An ambiguous result is not a failure/),
    ).toBeInTheDocument();
    expect(
      within(incidentRoom).getByText(
        "A timeout leaves acceptance unknown: the provider may have accepted the message, so the route stops instead of failing over.",
      ),
    ).toBeInTheDocument();
  });

  it("hides the advanced controls the challenge does not allow", () => {
    render(<Playground />);
    enableAdvancedControls();

    startTimeoutChallenge();

    expect(screen.queryByLabelText("Simulation seed")).not.toBeInTheDocument();
    expect(screen.queryByText("Retry policy")).not.toBeInTheDocument();
    expect(screen.queryByText("Circuit breaker")).not.toBeInTheDocument();
  });

  it("scores the expected outcome when the route stops on the unknown result", () => {
    render(<Playground />);

    startTimeoutChallenge();
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("The expected outcome")).toBeInTheDocument();
    expect(screen.getByText("100 of 100 points")).toBeInTheDocument();
    expect(screen.getByText(/Northstar Mail timed out/)).toBeInTheDocument();
  });

  it("shows the timeout as an unknown outcome and the route stopped", () => {
    render(<Playground />);

    startTimeoutChallenge();
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(within(result).getByText("1 attempt")).toBeInTheDocument();
    expect(within(result).getByText("Simulated ambiguous outcome")).toBeInTheDocument();
    expect(within(result).getByText("Simulated timeout")).toBeInTheDocument();
    expect(within(result).getByText("Outcome unknown")).toBeInTheDocument();
    expect(within(result).getByText("Timed out")).toBeInTheDocument();
  });

  it("scores a route that took the primary out as an acceptable outcome", () => {
    render(<Playground />);

    startTimeoutChallenge();
    fireEvent.click(providerToggle("Northstar Mail"));
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("An acceptable outcome")).toBeInTheDocument();
    expect(screen.getByText("50 of 100 points")).toBeInTheDocument();
    expect(screen.getByText(/Beacon Send confirmed the simulated delivery/)).toBeInTheDocument();
  });

  it("awards no points when the message never gets out", () => {
    render(<Playground />);

    startTimeoutChallenge();
    fireEvent.click(providerToggle("Northstar Mail"));
    fireEvent.click(providerToggle("Beacon Send"));
    fireEvent.click(providerToggle("Cobalt Relay"));
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("No points")).toBeInTheDocument();
  });

  it("keeps the route controls usable while the challenge allows them", () => {
    render(<Playground />);

    startTimeoutChallenge();

    expect(providerToggle("Northstar Mail")).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Beacon Send earlier" })).not.toBeDisabled();
  });
});

describe("the challenge progression", () => {
  /** Solves the primary-outage challenge. */
  function solveOutageChallenge(): void {
    fireEvent.click(
      screen.getByRole("button", {
        name: "Start the challenge: The primary provider is down",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
  }

  it("shows that no challenge is completed yet", () => {
    render(<Playground />);

    expect(screen.getByText(/0 of 3 challenges completed/)).toBeInTheDocument();
    expect(screen.getAllByText("Not completed yet.")).toHaveLength(3);
  });

  it("records a completion when a run reaches the expected outcome", () => {
    render(<Playground />);

    solveOutageChallenge();

    expect(screen.getByText(/1 of 3 challenges completed/)).toBeInTheDocument();
    const incidentRoom = screen.getByRole("group", { name: "Incident Room" });
    expect(within(incidentRoom).getByText(/Completed with 100 points/)).toBeInTheDocument();
  });

  it("keeps the completion after the challenge is left", () => {
    render(<Playground />);

    solveOutageChallenge();
    fireEvent.click(screen.getByRole("button", { name: "Leave this challenge" }));

    expect(screen.getByText(/1 of 3 challenges completed/)).toBeInTheDocument();
    const incidentRoom = screen.getByRole("group", { name: "Incident Room" });
    expect(within(incidentRoom).getByText(/Completed with 100 points/)).toBeInTheDocument();
  });

  it("does not record a completion for an acceptable outcome", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Start the challenge: The primary provider is down",
      }),
    );
    fireEvent.click(providerToggle("Northstar Mail"));
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(screen.getByText("50 of 100 points")).toBeInTheDocument();
    expect(screen.getByText(/0 of 3 challenges completed/)).toBeInTheDocument();
  });

  it("keeps the completion in the browser", async () => {
    render(<Playground />);

    solveOutageChallenge();

    await waitFor(() =>
      expect(window.localStorage.getItem(CHALLENGE_PROGRESS_STORAGE_KEY)).not.toBeNull(),
    );
  });

  it("clears the completion with the local data", async () => {
    render(<Playground />);

    solveOutageChallenge();
    await waitFor(() =>
      expect(window.localStorage.getItem(CHALLENGE_PROGRESS_STORAGE_KEY)).not.toBeNull(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear local data" }));

    await waitFor(() =>
      expect(window.localStorage.getItem(CHALLENGE_PROGRESS_STORAGE_KEY)).toBeNull(),
    );
    expect(screen.getByText(/0 of 3 challenges completed/)).toBeInTheDocument();
  });
});

describe("the Understand layer", () => {
  /** The disclosure of a concept, by its identifier. */
  function concept(conceptId: string): HTMLDetailsElement {
    const element = document.getElementById(`understand-${conceptId}`);
    if (!(element instanceof HTMLDetailsElement)) {
      throw new Error(`The concept ${conceptId} is not on the page.`);
    }
    return element;
  }

  it("presents the concepts as reference material", () => {
    render(<Playground />);

    expect(screen.getByRole("heading", { name: "The ideas behind the simulation" })).toBeVisible();
    expect(screen.getByText("Reference only")).toBeVisible();
  });

  it("keeps every concept closed until the reader opens it", () => {
    render(<Playground />);

    const disclosures = document.querySelectorAll("details.understand-concept");

    expect(disclosures.length).toBeGreaterThan(0);
    for (const disclosure of disclosures) {
      expect((disclosure as HTMLDetailsElement).open).toBe(false);
    }
  });

  it("opens the concept a link points at", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("link", {
        name: "Why a primary provider and its fallbacks are ordered this way",
      }),
    );

    expect(concept("primary-and-fallback").open).toBe(true);
    expect(concept("retries-and-backoff").open).toBe(false);
  });

  it("moves the focus to the concept it opens", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.click(
      screen.getByRole("link", {
        name: "How retries, backoff, and jitter work in practice",
      }),
    );

    expect(document.activeElement).toBe(concept("retries-and-backoff"));
  });

  it("explains the related terms inside the concept", () => {
    render(<Playground />);
    enableAdvancedControls();

    fireEvent.click(
      screen.getByRole("link", { name: "Why an idempotency key makes a repeated send safe" }),
    );

    const body = concept("idempotency-and-duplicates");
    expect(within(body).getByText("Related terms:")).toBeVisible();
    expect(within(body).getByRole("button", { name: /^idempotency key/ })).toBeInTheDocument();
  });

  it("shows the unknown-outcome link only when a run has an unknown outcome", () => {
    render(<Playground />);

    expect(
      screen.queryByRole("link", { name: "Why an unknown outcome stops the route" }),
    ).toBeNull();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Start the challenge: The primary provider times out",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    expect(
      screen.getByRole("link", { name: "Why an unknown outcome stops the route" }),
    ).toBeInTheDocument();
  });

  it("never changes the result of a run", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    const before = screen.getByRole("region", { name: "Simulation result" }).textContent;

    fireEvent.click(
      screen.getByRole("link", {
        name: "What reachability, acceptance, and delivery each promise",
      }),
    );

    expect(screen.getByRole("region", { name: "Simulation result" }).textContent).toBe(before);
  });

  it("draws the mechanic of the concept it belongs to", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("link", {
        name: "Why a primary provider and its fallbacks are ordered this way",
      }),
    );

    const figure = within(concept("primary-and-fallback")).getByRole("figure");
    expect(within(figure).getByText("How a route moves between providers")).toBeVisible();
    expect(within(figure).getByText(/The route starts at the enabled provider/)).toBeVisible();
  });

  it("keeps the diagram inside the disclosure", () => {
    render(<Playground />);

    const delivery = concept("delivery-lifecycle");

    expect(delivery.open).toBe(false);
    expect(within(delivery).getByRole("figure")).toBeInTheDocument();
  });

  it("names the role of every step in text", () => {
    render(<Playground />);

    fireEvent.click(screen.getByText("The delivery states and what each one means"));

    const figure = within(concept("delivery-lifecycle")).getByRole("figure");
    expect(within(figure).getAllByText("Decision").length).toBeGreaterThan(0);
    expect(within(figure).getAllByText("Start").length).toBeGreaterThan(0);
  });

  it("says every way out of a step in words", () => {
    render(<Playground />);

    fireEvent.click(screen.getByText("The delivery states and what each one means"));

    const figure = within(concept("delivery-lifecycle")).getByRole("figure");
    expect(
      within(figure).getByText(/If No: the provider refused before accepting/),
    ).toBeInTheDocument();
  });

  it("shows the sources a learner can check a concept against", () => {
    render(<Playground />);

    fireEvent.click(screen.getByText("The delivery states and what each one means"));

    expect(
      within(concept("delivery-lifecycle")).getByRole("link", {
        name: /^RFC 5321: Simple Mail Transfer Protocol/,
      }),
    ).toHaveAttribute("href", "https://www.rfc-editor.org/rfc/rfc5321.html");
    expect(
      within(concept("delivery-lifecycle")).getByRole("link", {
        name: /^RFC 3461: SMTP Service Extension/,
      }),
    ).toBeInTheDocument();
  });

  it("says that the references are not the simulator's rule", () => {
    render(<Playground />);

    fireEvent.click(screen.getByText("The delivery states and what each one means"));

    expect(
      within(concept("delivery-lifecycle")).getByText(
        /They are not the rule the simulator applies/,
      ),
    ).toBeInTheDocument();
  });

  it("opens a reference in a new tab without leaking the opener", () => {
    render(<Playground />);

    fireEvent.click(screen.getByText("The delivery states and what each one means"));

    const link = within(concept("delivery-lifecycle")).getByRole("link", {
      name: /^RFC 3461: SMTP Service Extension/,
    });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });
});

describe("the educator guides", () => {
  /** The educator guide of a challenge, by its identifier. */
  function guide(challengeId: string): HTMLDetailsElement {
    const element = document.getElementById(`educator-${challengeId}`);
    if (!(element instanceof HTMLDetailsElement)) {
      throw new Error(`The educator guide ${challengeId} is not on the page.`);
    }
    return element;
  }

  /** Opens the educator guide of a challenge and returns it. */
  function openGuide(challengeId: string): HTMLDetailsElement {
    const element = guide(challengeId);
    if (!element.open) {
      const summary = element.querySelector("summary");
      if (!summary) {
        throw new Error(`The educator guide ${challengeId} has no summary.`);
      }
      fireEvent.click(summary);
    }
    return element;
  }

  it("presents the guides as static reference material", () => {
    render(<Playground />);

    expect(
      screen.getByRole("heading", { name: "Discussion prompts and reproducible scenarios" }),
    ).toBeVisible();
    expect(screen.getByText("Static reference")).toBeVisible();
    expect(screen.getByText(/every outcome they describe is simulated/)).toBeVisible();
  });

  it("keeps every guide closed until a reader opens it", () => {
    render(<Playground />);

    const disclosures = document.querySelectorAll("details.educator-guide");

    expect(disclosures).toHaveLength(INCIDENT_CHALLENGES.length);
    for (const disclosure of disclosures) {
      expect((disclosure as HTMLDetailsElement).open).toBe(false);
      expect(disclosure.querySelector(".educator-body")).toBeNull();
    }

    const first = guide("primary-outage");
    const summary = first.querySelector("summary");
    if (!summary) {
      throw new Error("The first educator guide has no summary.");
    }
    fireEvent.click(summary);
    expect(first.open).toBe(true);
  });

  it("names each guide disclosure so a screen reader announces the challenge", () => {
    render(<Playground />);

    expect(screen.getByRole("group", { name: "The primary provider is down" })).toBe(
      guide("primary-outage"),
    );
  });

  it("gives every guide at least two discussion prompts and what to listen for", () => {
    render(<Playground />);

    for (const challenge of INCIDENT_CHALLENGES) {
      const body = openGuide(challenge.id);
      const prompts = body.querySelectorAll(".educator-prompts > li");

      expect(prompts.length).toBeGreaterThanOrEqual(2);
      expect(within(body).getAllByText("Listen for:")).toHaveLength(prompts.length);
      for (const prompt of prompts) {
        expect(prompt.querySelector(".educator-question")?.textContent?.trim()).toMatch(/\?$/);
      }
    }
  });

  it("shows the reproducible scenario reference of each challenge", () => {
    render(<Playground />);

    for (const challenge of INCIDENT_CHALLENGES) {
      const body = openGuide(challenge.id);
      const codes = [...body.querySelectorAll("code")].map((code) => code.textContent);

      expect(body).toHaveTextContent("Reproducible scenario reference");
      expect(body).toHaveTextContent("Provider behavior decides every outcome");
      expect(body).toHaveTextContent("provider-behavior");
      expect(body).toHaveTextContent("Starting route");
      expect(body).toHaveTextContent("Northstar Mail");
      expect(body).toHaveTextContent("Beacon Send");
      expect(body).toHaveTextContent("Cobalt Relay");
      expect(codes).toContain(challengeReplayKey(challenge));
    }
  });

  it("names the expected outcome of every guide as simulated", () => {
    render(<Playground />);

    expect(openGuide("primary-outage")).toHaveTextContent("Simulated delivery confirmed");
    expect(openGuide("primary-outage")).toHaveTextContent("Rejected before acceptance");
    expect(openGuide("primary-outage")).toHaveTextContent("Delivery confirmed");
    expect(openGuide("primary-throttle")).toHaveTextContent(
      /Opens after 2 consecutive definitive failures/,
    );
    expect(openGuide("primary-timeout")).toHaveTextContent("Simulated ambiguous outcome");
    expect(openGuide("primary-timeout")).toHaveTextContent("Outcome unknown");
  });

  it("says that the reference is derived from the challenge catalog and never changes a run", () => {
    render(<Playground />);

    expect(openGuide("primary-outage")).toHaveTextContent(
      "Derived from the challenge catalog, so the reference cannot drift from the challenge it describes.",
    );
    expect(openGuide("primary-outage")).toHaveTextContent("Every state named here is simulated.");
  });
});

describe("the accessibility of the interface", () => {
  it("gives every control an accessible name", () => {
    render(<Playground />);

    const controls = [
      ...screen.getAllByRole("button"),
      ...screen.getAllByRole("link"),
      ...screen.getAllByRole("checkbox"),
    ];

    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      expect(accessibleNameOf(control)).not.toBe("");
    }
  });

  it("labels every input", () => {
    render(<Playground />);
    enableAdvancedControls();

    const inputs = screen.getAllByRole("textbox").concat(screen.getAllByRole("spinbutton"));
    const numberInputs = screen.getAllByRole("spinbutton");

    expect(inputs.length).toBeGreaterThan(0);
    for (const input of inputs) {
      const label = input.getAttribute("aria-label");
      const labelledBy = input.getAttribute("aria-labelledby");
      const hasLabelElement = document.querySelector(`label[for="${input.id}"]`) !== null;

      expect(label || labelledBy || hasLabelElement).toBeTruthy();
    }
    expect(numberInputs.length).toBeGreaterThan(0);
  });

  it("uses one top-level heading and never skips a level", () => {
    render(<HomePage />);

    const levels = headingLevels();

    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    expect(levels[0]).toBe(1);
    for (const [index, level] of levels.entries()) {
      const previous = levels[index - 1];
      if (previous !== undefined) {
        expect(level - previous).toBeLessThanOrEqual(1);
      }
    }
  });

  it("announces the result of a run through a live region", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("Simulated");
  });

  it("states every status in words, not in colour alone", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const result = screen.getByRole("region", { name: "Simulation result" });
    expect(result).toHaveTextContent("Simulated delivery confirmed");
    expect(result).toHaveTextContent("Delivery state");
    expect(result).toHaveTextContent("Failure category");
  });

  it("keeps the glossary term a button with an expanded state", () => {
    render(<Playground />);

    const term = screen.getAllByRole("button", { name: /^seed/ })[0];
    expect(term).toHaveAttribute("aria-expanded");
    expect(term).toHaveAttribute("aria-controls");
  });

  it("includes the visible label in the accessible name of a provider toggle", () => {
    render(<Playground />);

    const toggle = providerToggle("Northstar Mail");

    expect(accessibleNameOf(toggle)).toBe("Enabled: Northstar Mail");
    expect(toggle.closest("label")).toHaveTextContent("Enabled");
  });

  it("groups the priority controls of each provider under an accessible name", () => {
    render(<Playground />);

    const group = screen.getByRole("group", { name: "Change Northstar Mail priority" });
    expect(
      within(group).getByRole("button", { name: "Move Northstar Mail earlier" }),
    ).toBeVisible();
    expect(within(group).getByRole("button", { name: "Move Northstar Mail later" })).toBeVisible();
  });

  it("names the disclosure a link opens so a screen reader announces the concept", () => {
    render(<Playground />);

    expect(screen.getByRole("group", { name: "What a provider actually promises" })).toBe(
      document.getElementById("understand-delivery-lifecycle"),
    );
  });
});
