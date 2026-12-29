// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The Mail-Chemistry mission panel: the campaign view of the game.
 *
 * A mission is one guided incident of the campaign. The panel is presentational: it reports the
 * campaign's XP and level, which missions are open, and how the running mission scored, and the
 * playground owns the state. The mission itself runs through the same engine, the same control
 * gating, and the same result panel as every other run, and the briefing of the running mission is
 * rendered by the shared `ChallengeBriefing`.
 *
 * XP and unlocks are derived from the completions already recorded for the Incident Room
 * challenges, so the campaign adds no second progress record and never changes what a mission
 * does. Every result stays simulated.
 */

import type { Challenge } from "@/lib/simulation/challenge";
import type { ChallengeEvaluation } from "@/lib/simulation/challenge-outcome";
import type { ChallengeCompletionState } from "@/lib/simulation/challenge-progress";
import { MAIL_CHEMISTRY_MISSIONS, missionChallenge, type Mission } from "@/lib/simulation/missions";
import type { MissionLevel, MissionProgressState } from "@/lib/simulation/progression";
import { ChallengeBriefing } from "@/features/playground/ChallengeBriefing";

export interface MissionPanelProps {
  /** The mission that is running, or `null` when the campaign list is shown. */
  activeMission: Mission | null;
  /** The challenge the running mission runs, or `null`. */
  activeChallenge: Challenge | null;
  evaluation: ChallengeEvaluation | null;
  /** Reports how a challenge stands against the recorded progress. */
  completionStateFor: (challenge: Challenge) => ChallengeCompletionState;
  /** How every mission stands against the progress, in campaign order. */
  missionStates: readonly MissionProgressState[];
  /** The XP the recorded progress earns across the campaign. */
  xpTotal: number;
  /** The campaign level the XP total stands on. */
  level: MissionLevel;
  onStartMission: (missionId: string) => void;
  onLeaveMission: () => void;
}

export function MissionPanel({
  activeMission,
  activeChallenge,
  evaluation,
  completionStateFor,
  missionStates,
  xpTotal,
  level,
  onStartMission,
  onLeaveMission,
}: MissionPanelProps) {
  return (
    <fieldset className="policy-fieldset incident-fieldset">
      <legend>Missions</legend>
      <p className="field-help">
        Every mission is one simulated email incident to troubleshoot. Missions run through the same
        engine as the Free Lab, so nothing here sends an email.
      </p>
      <p className="mission-xp">
        Campaign progress: {xpTotal} XP · Level {level.level}
        {level.nextFloorXp === null
          ? " · the top level of the campaign"
          : ` · the next level opens at ${level.nextFloorXp} XP`}
      </p>
      <p className="field-help">
        XP and unlocked missions are derived from the completions kept in this browser only, and
        they never change what a mission does.
      </p>

      {activeMission && activeChallenge ? (
        <ActiveMission
          mission={activeMission}
          challenge={activeChallenge}
          evaluation={evaluation}
          completionState={completionStateFor(activeChallenge)}
          xpTotal={xpTotal}
          level={level}
          onLeaveMission={onLeaveMission}
        />
      ) : (
        <MissionList missionStates={missionStates} onStartMission={onStartMission} />
      )}
    </fieldset>
  );
}

interface MissionListProps {
  missionStates: readonly MissionProgressState[];
  onStartMission: (missionId: string) => void;
}

function MissionList({ missionStates, onStartMission }: MissionListProps) {
  return (
    <ul className="preset-list">
      {MAIL_CHEMISTRY_MISSIONS.map((mission, index) => (
        <MissionCard
          key={mission.id}
          mission={mission}
          state={missionStates[index]}
          onStartMission={onStartMission}
        />
      ))}
    </ul>
  );
}

interface MissionCardProps {
  mission: Mission;
  /** How the mission stands against the progress. */
  state: MissionProgressState | undefined;
  onStartMission: (missionId: string) => void;
}

function MissionCard({ mission, state, onStartMission }: MissionCardProps) {
  const challenge = missionChallenge(mission);
  // The campaign validator keeps every mission on a challenge that exists; an unresolved one
  // renders as a closed card instead of pretending to be playable.
  if (!challenge) {
    return null;
  }

  const status = state?.status ?? "locked";

  return (
    <li className="preset-card">
      <h3>
        Mission {mission.number} — {challenge.title}
      </h3>
      <p className="preset-lesson">{challenge.learningObjective}</p>
      <p className="field-help">
        {describeMissionStatus(status, state?.points ?? null, mission.number)}
      </p>
      {status === "locked" ? null : (
        <button
          type="button"
          className="primary-button"
          onClick={() => onStartMission(mission.id)}
          aria-label={`Start the mission: ${challenge.title}`}
        >
          Start this mission
        </button>
      )}
    </li>
  );
}

/** Describes a mission's status in words, never through color alone. */
function describeMissionStatus(
  status: MissionProgressState["status"],
  points: number | null,
  missionNumber: number,
): string {
  if (status === "locked") {
    return `Locked. Complete Mission ${missionNumber - 1} to open it.`;
  }
  if (status === "completed") {
    return `Completed with ${points ?? 0} points — ${points ?? 0} XP earned. It can be replayed any time.`;
  }
  if (status === "outdated") {
    return "Completed earlier, but the incident changed since then. Run it again to complete the current version.";
  }
  return "Open. Reach the expected outcome to complete the mission and earn its XP.";
}

interface ActiveMissionProps {
  mission: Mission;
  challenge: Challenge;
  evaluation: ChallengeEvaluation | null;
  completionState: ChallengeCompletionState;
  xpTotal: number;
  level: MissionLevel;
  onLeaveMission: () => void;
}

function ActiveMission({
  mission,
  challenge,
  evaluation,
  completionState,
  xpTotal,
  level,
  onLeaveMission,
}: ActiveMissionProps) {
  return (
    <div className="incident-challenge">
      <h3>
        Mission {mission.number} — {challenge.title}
      </h3>
      <ChallengeBriefing
        challenge={challenge}
        evaluation={evaluation}
        completionState={completionState}
        leaveLabel="Leave this mission"
        onLeave={onLeaveMission}
      />
      {evaluation ? (
        <MissionRunNote
          evaluation={evaluation}
          xpTotal={xpTotal}
          level={level}
          missionNumber={mission.number}
        />
      ) : null}
    </div>
  );
}

interface MissionRunNoteProps {
  evaluation: ChallengeEvaluation;
  xpTotal: number;
  level: MissionLevel;
  missionNumber: number;
}

/**
 * What the run means for the campaign: the completion screen and the XP award.
 *
 * The scored feedback itself — the outcome, the points, and the explanation — is rendered by the
 * shared briefing. This note reports only the progression consequence, so the two never disagree.
 */
function MissionRunNote({ evaluation, xpTotal, level, missionNumber }: MissionRunNoteProps) {
  if (evaluation.expected) {
    return (
      <div className="incident-result" role="status">
        <h4>Mission {missionNumber} complete</h4>
        <p className="incident-score">
          +{evaluation.points} XP · Campaign progress: {xpTotal} XP · Level {level.level}
        </p>
        <p>
          The completion is kept in this browser only, and a replay of the mission reproduces the
          same simulated run.
        </p>
        {level.nextFloorXp === null ? (
          <p>You have reached the top level of the campaign.</p>
        ) : (
          <p>The next level opens at {level.nextFloorXp} XP.</p>
        )}
      </div>
    );
  }

  if (evaluation.outcome) {
    return (
      <div className="incident-result" role="status">
        <h4>Not a mission completion yet</h4>
        <p>
          The run reached an acceptable outcome, which earns points but does not complete the
          mission. Reach the expected outcome to complete Mission {missionNumber} and earn its XP.
        </p>
      </div>
    );
  }

  return null;
}
