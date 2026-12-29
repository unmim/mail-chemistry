// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The educator panel: discussion prompts and reproducible scenario references.
 *
 * The panel is reference material. Every guide is progressively disclosed, so a class sees one
 * challenge at a time without a wall of text, and nothing in the panel is required to run a
 * simulation or to finish a challenge.
 *
 * The panel renders the content of `educator.ts` and derives each reference from the challenge
 * catalog. It never decides an outcome, changes a rule, or edits a stored record.
 */

import { useState } from "react";
import { INCIDENT_CHALLENGES } from "@/lib/simulation/challenges";
import type { Challenge } from "@/lib/simulation/challenge";
import { getEducatorGuide, type EducatorGuide } from "@/features/playground/educator";
import {
  buildScenarioReference,
  formatCircuitBreakerPolicy,
  formatRetryPolicy,
  formatScenarioControls,
  type ScenarioReference,
} from "@/features/playground/scenario-reference";

/** The prefix of the element identifier that names an educator guide. */
const ID_PREFIX = "educator-";

export function EducatorPanel() {
  return (
    <section className="panel educator-panel" aria-labelledby="educator-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Educators</p>
          <h2 id="educator-heading">Discussion prompts and reproducible scenarios</h2>
        </div>
        <span className="simulation-chip">Static reference</span>
      </div>
      <p className="panel-intro">
        Each guide pairs an Incident Room challenge with questions for a class discussion and the
        exact configuration the challenge starts with, so a class can reproduce the same simulated
        run. The guides are reference text only: they never change a challenge, a run, or a rule of
        the engine, and every outcome they describe is simulated.
      </p>

      <ul className="educator-list">
        {INCIDENT_CHALLENGES.map((challenge) => (
          <li key={challenge.id}>
            <EducatorGuideDetails challenge={challenge} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * One challenge's educator guide, inside a closed disclosure.
 *
 * The body is only rendered while the disclosure is open, so a closed guide adds nothing to the
 * page for a class member who has not asked to read it. The disclosure stays a native `details`
 * element, so it works without a pointer and announces its expanded state.
 */
function EducatorGuideDetails({ challenge }: { challenge: Challenge }) {
  const [expanded, setExpanded] = useState(false);
  const guide = getEducatorGuide(challenge.id);
  const built = buildScenarioReference(challenge);

  if (!guide) {
    return (
      <div className="preset-card">
        <h3>{challenge.title}</h3>
        <p className="field-help">No educator guide is available for this challenge.</p>
      </div>
    );
  }

  if (!built.ok) {
    return (
      <div className="preset-card">
        <h3>{challenge.title}</h3>
        <p className="field-help">{built.message}</p>
      </div>
    );
  }

  return (
    <details
      id={`${ID_PREFIX}${challenge.id}`}
      className="educator-guide"
      role="group"
      aria-labelledby={`${ID_PREFIX}${challenge.id}-title`}
    >
      <summary
        id={`${ID_PREFIX}${challenge.id}-title`}
        onClick={() => setExpanded((current) => !current)}
      >
        {challenge.title}
      </summary>
      {expanded ? <EducatorGuideBody guide={guide} reference={built.reference} /> : null}
    </details>
  );
}

/** The prompts and the reproducible reference of one guide. */
function EducatorGuideBody({
  guide,
  reference,
}: {
  guide: EducatorGuide;
  reference: ScenarioReference;
}) {
  return (
    <div className="educator-body">
      <h3>Discussion prompts</h3>
      <ol className="educator-prompts">
        {guide.prompts.map((prompt) => (
          <li key={prompt.id}>
            <p className="educator-question">{prompt.question}</p>
            <p className="field-help">
              <strong>Listen for:</strong> {prompt.listeningFor}
            </p>
          </li>
        ))}
      </ol>

      <h3>Reproducible scenario reference</h3>
      <dl className="educator-reference">
        <div>
          <dt>Scenario</dt>
          <dd>
            {reference.scenarioTitle} (<code>{reference.scenarioId}</code>)
          </dd>
        </div>
        <div>
          <dt>Seed</dt>
          <dd>{reference.seed}</dd>
        </div>
        <div>
          <dt>Challenge version</dt>
          <dd>{reference.challengeVersion}</dd>
        </div>
        <div>
          <dt>Replay key</dt>
          <dd>
            <code>{reference.replayKey}</code>
          </dd>
        </div>
        <div>
          <dt>Starting route</dt>
          <dd>
            <ol className="educator-route">
              {reference.route.map((step) => (
                <li key={step.priority}>
                  {step.providerName} — {step.enabled ? "enabled" : "disabled"},{" "}
                  {step.behaviorPinned ? "challenge profile" : "catalog profile"}
                </li>
              ))}
            </ol>
          </dd>
        </div>
        <div>
          <dt>Retry policy</dt>
          <dd>{formatRetryPolicy(reference.retryPolicy)}</dd>
        </div>
        <div>
          <dt>Circuit breaker</dt>
          <dd>{formatCircuitBreakerPolicy(reference.circuitBreakerPolicy)}</dd>
        </div>
        <div>
          <dt>Controls the challenge allows</dt>
          <dd>{formatScenarioControls(reference.controls)}</dd>
        </div>
        <div>
          <dt>Expected outcome</dt>
          <dd>
            {reference.expectedStatusLabel}:
            <ol className="educator-route">
              {reference.expectedAttempts.map((attempt) => (
                <li key={`${attempt.providerName}-${attempt.stateLabel}`}>
                  {attempt.providerName} — {attempt.stateLabel}
                </li>
              ))}
            </ol>
          </dd>
        </div>
      </dl>
      <p className="field-help">
        Derived from the challenge catalog, so the reference cannot drift from the challenge it
        describes. Every state named here is simulated.
      </p>
    </div>
  );
}
