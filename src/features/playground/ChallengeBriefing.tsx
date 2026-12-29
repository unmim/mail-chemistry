// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The briefing of the challenge that is currently running.
 *
 * The component is presentational and shared by the panels that can start a challenge: the
 * Incident Room and the Mail-Chemistry mission panel render the same premise, the same rules, and
 * the same scored result, so a challenge cannot read differently depending on where it was
 * started. The heading that names the challenge belongs to the panel.
 */

import type { Challenge, ChallengeControl } from "@/lib/simulation/challenge";
import type { ChallengeEvaluation } from "@/lib/simulation/challenge-outcome";
import type { ChallengeCompletionState } from "@/lib/simulation/challenge-progress";

export interface ChallengeBriefingProps {
  challenge: Challenge;
  evaluation: ChallengeEvaluation | null;
  /** Reports how the challenge stands against the recorded progress. */
  completionState: ChallengeCompletionState;
  /** The label of the leave control, in the words the panel uses. */
  leaveLabel: string;
  onLeave: () => void;
}

export function ChallengeBriefing({
  challenge,
  evaluation,
  completionState,
  leaveLabel,
  onLeave,
}: ChallengeBriefingProps) {
  return (
    <>
      <p className="incident-premise">{challenge.premise}</p>
      <p className="field-help">{describeCompletion(completionState)}</p>

      <div className="incident-detail">
        <h4>What this challenge teaches</h4>
        <p>{challenge.learningObjective}</p>
      </div>

      <div className="incident-detail">
        <h4>The rules of the simulation</h4>
        <ul className="incident-rules">
          {challenge.simulationRules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </div>

      <div className="incident-detail">
        <h4>The controls you may use</h4>
        <p>{describeControls(challenge.availableControls)}</p>
      </div>

      <div className="incident-detail">
        <h4>The trade-off</h4>
        <p>{challenge.tradeOff}</p>
      </div>

      {challenge.hints && challenge.hints.length > 0 ? (
        <details className="incident-hints">
          <summary>Hints ({challenge.hints.length})</summary>
          <ol className="incident-rules">
            {challenge.hints.map((hint) => (
              <li key={hint.title}>
                <strong>{hint.title}.</strong> {hint.body}
              </li>
            ))}
          </ol>
        </details>
      ) : null}

      {evaluation ? <ChallengeResult evaluation={evaluation} /> : null}

      <button type="button" className="secondary-button" onClick={onLeave}>
        {leaveLabel}
      </button>
      <p className="field-help">
        Leaving keeps the route and the result as they are. Start it again to begin from the
        beginning.
      </p>
    </>
  );
}

interface ChallengeResultProps {
  evaluation: ChallengeEvaluation;
}

function ChallengeResult({ evaluation }: ChallengeResultProps) {
  if (!evaluation.outcome) {
    return (
      <div className="incident-result" role="status">
        <h4>No points</h4>
        <p>
          This run did not reach an outcome the challenge describes, so it earns no points. Read the
          attempt history and the message flow, then change the route and run it again.
        </p>
      </div>
    );
  }

  return (
    <div className="incident-result" role="status">
      <h4>{evaluation.expected ? "The expected outcome" : "An acceptable outcome"}</h4>
      <p className="incident-score">
        {evaluation.points} of {evaluation.maxPoints} points
      </p>
      <p>{evaluation.outcome.explanation}</p>
    </div>
  );
}

/** Describes the completion state of a challenge in the words the interface uses. */
export function describeCompletion(state: ChallengeCompletionState): string {
  if (state.status === "completed") {
    return `Completed with ${state.points} points. Replaying this challenge reproduces the same run.`;
  }

  if (state.status === "outdated") {
    return "Completed earlier, but this challenge has changed since then. Run it again to complete the current version.";
  }

  return "Not completed yet.";
}

/** Describes the controls a challenge allows in the words the interface uses. */
function describeControls(controls: readonly ChallengeControl[]): string {
  if (controls.length === 0) {
    return "This challenge does not let you change anything. Run the simulation and read the result.";
  }

  const names = controls.map((control) => CONTROL_NAMES[control]);
  return `This challenge lets you change ${joinNames(names)}. Everything else is fixed by the challenge.`;
}

/** The name of every control a challenge can allow. */
const CONTROL_NAMES: Record<ChallengeControl, string> = {
  "provider-order": "the order of the providers",
  "provider-enablement": "which providers are enabled",
  seed: "the simulation seed",
  "retry-policy": "the retry policy",
  "circuit-breaker": "the circuit breaker",
  "provider-profile": "the provider profiles",
};

/** Joins a list of names into readable prose. */
function joinNames(names: readonly string[]): string {
  if (names.length === 1) {
    return names[0] ?? "";
  }
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
