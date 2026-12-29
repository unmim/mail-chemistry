// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  MAIL_CHEMISTRY_MISSIONS,
  getMission,
  isMissionId,
  missionChallenge,
  validateMissionCatalog,
  validateMissions,
  type Mission,
} from "@/lib/simulation/missions";

describe("the mission catalog", () => {
  it("is well formed against its authoring rules", () => {
    expect(validateMissionCatalog()).toEqual([]);
  });

  it("orders the missions from 1 without a gap", () => {
    expect(MAIL_CHEMISTRY_MISSIONS.map((mission) => mission.number)).toEqual(
      MAIL_CHEMISTRY_MISSIONS.map((_, index) => index + 1),
    );
  });

  it("uses every mission identifier once", () => {
    const ids = MAIL_CHEMISTRY_MISSIONS.map((mission) => mission.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("runs every mission on a scored challenge of the Incident Room catalog", () => {
    for (const mission of MAIL_CHEMISTRY_MISSIONS) {
      const challenge = missionChallenge(mission);
      expect(challenge, `mission ${mission.id} has no challenge`).toBeDefined();
      expect(challenge?.score, `the challenge of ${mission.id} has no score`).toBeDefined();
    }
  });

  it("references each challenge at most once", () => {
    const challengeIds = MAIL_CHEMISTRY_MISSIONS.map((mission) => mission.challengeId);
    expect(new Set(challengeIds).size).toBe(challengeIds.length);
  });

  it("finds a mission by its identifier", () => {
    const first = MAIL_CHEMISTRY_MISSIONS[0];
    expect(first).toBeDefined();
    expect(getMission(first?.id ?? "")).toEqual(first);
  });

  it("reports an unknown mission identifier", () => {
    expect(getMission("mission-999")).toBeUndefined();
    expect(isMissionId("mission-999")).toBe(false);
    expect(isMissionId(MAIL_CHEMISTRY_MISSIONS[0]?.id ?? "")).toBe(true);
  });

  it("resolves no challenge for a mission that names an unknown one", () => {
    const broken: Mission = { id: "mission-x", number: 1, challengeId: "gone" };
    expect(missionChallenge(broken)).toBeUndefined();
  });

  it("never carries a recipient, a message, or a credential", () => {
    const text = JSON.stringify(MAIL_CHEMISTRY_MISSIONS).toLowerCase();
    expect(text).not.toContain("password");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("recipient");
  });
});

describe("the mission authoring rules", () => {
  it("reports an empty campaign", () => {
    expect(validateMissions([])).toEqual(["The campaign holds no mission."]);
  });

  it("reports a repeated mission identifier", () => {
    const missions: Mission[] = [
      { id: "mission-1", number: 1, challengeId: "primary-outage" },
      { id: "mission-1", number: 2, challengeId: "primary-throttle" },
    ];
    expect(validateMissions(missions)).toContain(
      "mission-1: the mission identifier is used twice.",
    );
  });

  it("reports a mission out of campaign order", () => {
    const missions: Mission[] = [{ id: "mission-1", number: 2, challengeId: "primary-outage" }];
    expect(validateMissions(missions)).toEqual([
      "mission-1: the mission is number 2, but its place in the campaign is 1.",
    ]);
  });

  it("reports a mission that names an unknown challenge", () => {
    const missions: Mission[] = [{ id: "mission-1", number: 1, challengeId: "gone" }];
    expect(validateMissions(missions)).toEqual([
      "mission-1: the mission references the unknown challenge gone.",
    ]);
  });

  it("reports a challenge used by two missions", () => {
    const missions: Mission[] = [
      { id: "mission-1", number: 1, challengeId: "primary-outage" },
      { id: "mission-2", number: 2, challengeId: "primary-outage" },
    ];
    expect(validateMissions(missions)).toContain(
      "mission-2: the challenge primary-outage is already used by another mission.",
    );
  });

  it("reports every problem at once", () => {
    const missions: Mission[] = [
      { id: "mission-1", number: 3, challengeId: "gone" },
      { id: "mission-1", number: 2, challengeId: "primary-outage" },
    ];
    expect(validateMissions(missions).length).toBeGreaterThanOrEqual(2);
  });
});
