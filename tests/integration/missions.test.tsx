// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Playground } from "@/features/playground/Playground";
import { CHALLENGE_PROGRESS_STORAGE_KEY } from "@/lib/storage/challenge-progress";

/** The enable toggle of a provider, by its accessible name in either state. */
function providerToggle(providerName: string): HTMLElement {
  return screen.getByRole("checkbox", {
    name: new RegExp(`^(?:Enabled|Disabled): ${providerName}$`),
  });
}

/** The campaign panel, by its accessible name. */
function missionsPanel(): HTMLElement {
  return screen.getByRole("group", { name: "Missions" });
}

/** Starts the campaign's first mission. */
function startFirstMission(): void {
  fireEvent.click(
    screen.getByRole("button", { name: "Start the mission: The primary provider is down" }),
  );
}

describe("the Mail-Chemistry missions", () => {
  it("opens the first mission and locks the rest for a new player", () => {
    render(<Playground />);

    const missions = missionsPanel();
    expect(
      within(missions).getByText("Mission 1 — The primary provider is down"),
    ).toBeInTheDocument();
    expect(
      within(missions).getByText("Mission 2 — The primary provider is throttling"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Start the mission: The primary provider is down" }),
    ).toBeInTheDocument();
    expect(
      within(missions).getByText("Locked. Complete Mission 1 to open it."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "Start the mission: The primary provider is throttling",
      }),
    ).not.toBeInTheDocument();
    expect(within(missions).getByText(/Campaign progress: 0 XP · Level 1/)).toBeInTheDocument();
  });

  it("starts a mission and shows its briefing with the simulation rules", () => {
    render(<Playground />);

    startFirstMission();

    const missions = missionsPanel();
    expect(
      within(missions).getByText("Mission 1 — The primary provider is down"),
    ).toBeInTheDocument();
    expect(
      within(missions).getByText(/A release announcement has to go out now/),
    ).toBeInTheDocument();
    expect(within(missions).getByText("What this challenge teaches")).toBeInTheDocument();
    expect(within(missions).getByText("The rules of the simulation")).toBeInTheDocument();
    // The mission fixes the scenario and hands the run to the shared playground controls.
    expect(screen.getByLabelText("Simulated scenario")).toBeDisabled();
  });

  it("keeps the Incident Room list available while a mission runs", () => {
    render(<Playground />);

    startFirstMission();

    expect(
      screen.getByRole("button", { name: "Start the challenge: The primary provider is down" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Leave this challenge" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Leave this mission" })).toBeInTheDocument();
  });

  it("completes the mission with XP when the run reaches the expected outcome", () => {
    render(<Playground />);

    startFirstMission();
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const missions = missionsPanel();
    expect(within(missions).getByText("Mission 1 complete")).toBeInTheDocument();
    expect(
      within(missions).getByText(/\+100 XP · Campaign progress: 100 XP · Level 2/),
    ).toBeInTheDocument();
    expect(within(missions).getByText("The expected outcome")).toBeInTheDocument();
    expect(
      within(missions).getByText(
        /Beacon Send could safely take it and confirm the simulated delivery/,
      ),
    ).toBeInTheDocument();
    expect(within(missions).getByText(/the next level opens at 200 XP/)).toBeInTheDocument();
  });

  it("does not complete the mission for an acceptable outcome", () => {
    render(<Playground />);

    startFirstMission();
    fireEvent.click(providerToggle("Northstar Mail"));
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));

    const missions = missionsPanel();
    expect(within(missions).getByText("50 of 100 points")).toBeInTheDocument();
    expect(within(missions).getByText("Not a mission completion yet")).toBeInTheDocument();
    expect(within(missions).getByText(/Campaign progress: 0 XP · Level 1/)).toBeInTheDocument();
  });

  it("unlocks the next mission after a completion", () => {
    render(<Playground />);

    startFirstMission();
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    fireEvent.click(screen.getByRole("button", { name: "Leave this mission" }));

    const missions = missionsPanel();
    expect(
      within(missions).getByText(/Completed with 100 points — 100 XP earned/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Start the mission: The primary provider is throttling" }),
    ).toBeInTheDocument();
    expect(
      within(missions).getByText("Locked. Complete Mission 2 to open it."),
    ).toBeInTheDocument();
  });

  it("keeps the campaign progress in the browser and clears it with the local data", async () => {
    render(<Playground />);

    startFirstMission();
    fireEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    await waitFor(() =>
      expect(window.localStorage.getItem(CHALLENGE_PROGRESS_STORAGE_KEY)).not.toBeNull(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Clear local data" }));

    await waitFor(() =>
      expect(window.localStorage.getItem(CHALLENGE_PROGRESS_STORAGE_KEY)).toBeNull(),
    );
    const missions = missionsPanel();
    expect(within(missions).getByText(/Campaign progress: 0 XP · Level 1/)).toBeInTheDocument();
    // Leaving the mission shows the campaign list again, locked as it was for a new player.
    fireEvent.click(screen.getByRole("button", { name: "Leave this mission" }));
    expect(
      within(missions).getByText("Locked. Complete Mission 1 to open it."),
    ).toBeInTheDocument();
  });

  it("describes every mission status in words instead of color alone", () => {
    render(<Playground />);

    const missions = missionsPanel();
    expect(within(missions).getByText(/Open\. Reach the expected outcome/)).toBeInTheDocument();
    expect(within(missions).getAllByText(/Locked\./)).toHaveLength(2);
  });
});
