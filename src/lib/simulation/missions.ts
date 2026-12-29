// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The Mail-Chemistry mission campaign.
 *
 * A mission is campaign data: its place in the campaign and the authored challenge it runs. It
 * carries no scenario, route, outcome, or score of its own — the challenge catalog stays the single
 * owner of the simulation content, so a mission can never re-describe a run or change what the
 * engine decides. The briefing, the objective, the rules, and the outcomes a player sees are the
 * referenced challenge's own.
 *
 * Missions unlock in campaign order: the first mission is always open, and a later mission opens
 * when the previous one stands as completed. The unlock and XP rules live in `progression.ts`.
 */

import type { Challenge } from "@/lib/simulation/challenge";
import { getIncidentChallenge, isIncidentChallengeId } from "@/lib/simulation/challenges";

/** One mission of the Mail-Chemistry campaign. */
export interface Mission {
  /** The stable identifier of the mission. */
  id: string;
  /** The 1-based position in the campaign, which is also the unlock order. */
  number: number;
  /** The authored challenge this mission runs. */
  challengeId: string;
}

/** The missions of the campaign, in unlock order. */
export const MAIL_CHEMISTRY_MISSIONS: readonly Mission[] = [
  { id: "mission-1", number: 1, challengeId: "primary-outage" },
  { id: "mission-2", number: 2, challengeId: "primary-throttle" },
  { id: "mission-3", number: 3, challengeId: "primary-timeout" },
];

/** The mission with the given identifier, when the campaign holds one. */
export function getMission(id: string): Mission | undefined {
  return MAIL_CHEMISTRY_MISSIONS.find((mission) => mission.id === id);
}

/** Whether the identifier names a mission of the campaign. */
export function isMissionId(id: string): boolean {
  return MAIL_CHEMISTRY_MISSIONS.some((mission) => mission.id === id);
}

/** The authored challenge a mission runs. */
export function missionChallenge(mission: Mission): Challenge | undefined {
  return getIncidentChallenge(mission.challengeId);
}

/**
 * Checks a mission list against its authoring rules.
 *
 * The function returns every problem it finds, so a broken campaign is caught before a player
 * meets it. An empty list means the campaign is well formed.
 */
export function validateMissions(missions: readonly Mission[]): string[] {
  const issues: string[] = [];

  if (missions.length === 0) {
    issues.push("The campaign holds no mission.");
  }

  const seenIds = new Set<string>();
  const seenChallenges = new Set<string>();

  missions.forEach((mission, index) => {
    if (seenIds.has(mission.id)) {
      issues.push(`${mission.id}: the mission identifier is used twice.`);
    }
    seenIds.add(mission.id);

    if (mission.number !== index + 1) {
      issues.push(
        `${mission.id}: the mission is number ${mission.number}, but its place in the campaign is ${index + 1}.`,
      );
    }

    if (!isIncidentChallengeId(mission.challengeId)) {
      issues.push(
        `${mission.id}: the mission references the unknown challenge ${mission.challengeId}.`,
      );
      return;
    }

    if (seenChallenges.has(mission.challengeId)) {
      issues.push(
        `${mission.id}: the challenge ${mission.challengeId} is already used by another mission.`,
      );
    }
    seenChallenges.add(mission.challengeId);

    const challenge = getIncidentChallenge(mission.challengeId);
    if (challenge && !challenge.score) {
      issues.push(
        `${mission.id}: the challenge ${mission.challengeId} has no score, so the mission could never be completed.`,
      );
    }
  });

  return issues;
}

/**
 * Checks the whole campaign against its authoring rules.
 *
 * The function returns every problem it finds, so a broken campaign is caught before a player
 * meets it. An empty list means the campaign is well formed.
 */
export function validateMissionCatalog(): string[] {
  return validateMissions(MAIL_CHEMISTRY_MISSIONS);
}
