// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The Incident Room: a guided challenge built on the same engine as the Free Lab.
 *
 * The panel is presentational. It reports which challenge is running, what the challenge asks for,
 * and how the last run scored, and the playground owns the state. The briefing of the running
 * challenge is rendered by the shared `ChallengeBriefing`, so a challenge reads the same wherever
 * it was started.
 */

import { INCIDENT_CHALLENGES } from "@/lib/simulation/challenges";
import type { Challenge } from "@/lib/simulation/challenge";
import type { ChallengeEvaluation } from "@/lib/simulation/challenge-outcome";
import type { ChallengeCompletionState } from "@/lib/simulation/challenge-progress";
import { ChallengeBriefing, describeCompletion } from "@/features/playground/ChallengeBriefing";
import { UnderstandLink } from "@/features/playground/UnderstandLink";

export interface IncidentRoomProps {
  activeChallenge: Challenge | null;
  evaluation: ChallengeEvaluation | null;
  /** Reports how a challenge stands against the recorded progress. */
  completionStateFor: (challenge: Challenge) => ChallengeCompletionState;
  /** The number of challenges completed against their current content. */
  completedCount: number;
  onStartChallenge: (challengeId: string) => void;
  onLeaveChallenge: () => void;
}

export function IncidentRoom({
  activeChallenge,
  evaluation,
  completionStateFor,
  completedCount,
  onStartChallenge,
  onLeaveChallenge,
}: IncidentRoomProps) {
  return (
    <fieldset className="policy-fieldset incident-fieldset">
      <legend>Incident Room</legend>
      <p className="field-help">
        A guided challenge is a focused incident with one idea to learn. It runs through the same
        engine as the Free Lab, so nothing here sends an email.
      </p>
      <p className="field-help">
        <UnderstandLink conceptId="ambiguous-outcomes">
          What to do when a provider&apos;s answer never arrives
        </UnderstandLink>
      </p>
      <p className="field-help">
        {completedCount} of {INCIDENT_CHALLENGES.length} challenges completed. A challenge is
        completed when a run reaches the outcome it teaches. The progress is kept in this browser
        only, and it never changes what a challenge does.
      </p>

      {activeChallenge ? (
        <div className="incident-challenge">
          <h3>{activeChallenge.title}</h3>
          <ChallengeBriefing
            challenge={activeChallenge}
            evaluation={evaluation}
            completionState={completionStateFor(activeChallenge)}
            leaveLabel="Leave this challenge"
            onLeave={onLeaveChallenge}
          />
        </div>
      ) : (
        <ChallengeList
          completionStateFor={completionStateFor}
          onStartChallenge={onStartChallenge}
        />
      )}
    </fieldset>
  );
}

interface ChallengeListProps {
  completionStateFor: (challenge: Challenge) => ChallengeCompletionState;
  onStartChallenge: (challengeId: string) => void;
}

function ChallengeList({ completionStateFor, onStartChallenge }: ChallengeListProps) {
  return (
    <ul className="preset-list">
      {INCIDENT_CHALLENGES.map((challenge) => (
        <li key={challenge.id} className="preset-card">
          <h3>{challenge.title}</h3>
          <p className="preset-lesson">{challenge.learningObjective}</p>
          <p className="field-help">{describeCompletion(completionStateFor(challenge))}</p>
          <button
            type="button"
            className="primary-button"
            onClick={() => onStartChallenge(challenge.id)}
            aria-label={`Start the challenge: ${challenge.title}`}
          >
            Start this challenge
          </button>
        </li>
      ))}
    </ul>
  );
}
