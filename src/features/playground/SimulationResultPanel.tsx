// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import type { ReactNode } from "react";
import type { AttemptHistoryEntry, DeliveryState, SimulationResult } from "@/lib/simulation/types";
import { DELIVERY_STATE_GLOSSARY } from "@/features/playground/glossary";
import { GlossaryTerm } from "@/features/playground/GlossaryTerm";
import { UnderstandLink } from "@/features/playground/UnderstandLink";
import {
  CIRCUIT_STATE_LABELS,
  DELIVERY_STATE_LABELS,
  FAILURE_CATEGORY_LABELS,
  OUTCOME_LABELS,
  STATUS_LABELS,
} from "@/features/playground/run-labels";

interface SimulationResultPanelProps {
  result: SimulationResult | null;
}

export function SimulationResultPanel({ result }: SimulationResultPanelProps) {
  if (!result) {
    return (
      <section className="panel result-panel empty-result" aria-labelledby="result-panel-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Outcome</p>
            <h2 id="result-panel-heading">Simulation result</h2>
          </div>
          <span className="simulation-chip">Simulation only</span>
        </div>
        <p>
          Run a scenario to see the simulated attempt sequence and the{" "}
          <GlossaryTerm entryId="failover">failover decision</GlossaryTerm>.
        </p>
      </section>
    );
  }

  return (
    <section className="panel result-panel" aria-labelledby="result-panel-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Outcome</p>
          <h2 id="result-panel-heading">Simulation result</h2>
        </div>
        <span className="simulation-chip">Simulation only</span>
      </div>

      <div className={`result-summary status-${result.status}`} role="status" aria-live="polite">
        <span className="result-label">{STATUS_LABELS[result.status]}</span>
        <p>{result.reason}</p>
        <span className="attempt-count">
          {result.attempts.length} {result.attempts.length === 1 ? "attempt" : "attempts"}
        </span>
      </div>

      <dl className="run-details">
        <div className="run-detail">
          <dt>Run seed</dt>
          <dd>{result.seed}</dd>
        </div>
        <div className="run-detail">
          <dt>Engine version</dt>
          <dd>{result.engineVersion}</dd>
        </div>
        <div className="run-detail">
          <dt>Scenario version</dt>
          <dd>{result.scenarioVersion}</dd>
        </div>
        <div className="run-detail">
          <dt>Total simulated latency</dt>
          <dd>{result.totalLatencyMs} ms</dd>
        </div>
        <div className="run-detail">
          <dt>Retry limit</dt>
          <dd>{result.retryPolicy.maxRetries}</dd>
        </div>
        <div className="run-detail">
          <dt>Circuit breaker</dt>
          <dd>{result.circuitPolicy.enabled ? "Enabled" : "Disabled"}</dd>
        </div>
      </dl>

      {result.circuitPolicy.enabled ? (
        <div className="circuit-summary">
          <h3>Circuit states</h3>
          <ul className="circuit-list">
            {result.circuits.map((circuit) => (
              <li key={circuit.providerId} className={`circuit-entry circuit-${circuit.state}`}>
                <span className="circuit-provider">{circuit.providerName}</span>
                <span className="circuit-state">{CIRCUIT_STATE_LABELS[circuit.state]}</span>
                <span className="circuit-failures">
                  {circuit.consecutiveFailures} consecutive failures
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="field-help">
        <UnderstandLink conceptId="delivery-lifecycle">
          What reachability, acceptance, and delivery each promise
        </UnderstandLink>
      </p>

      {result.attempts.some((attempt) => attempt.deliveryState === "unknown") ? (
        <p className="field-help">
          <UnderstandLink conceptId="ambiguous-outcomes">
            Why an unknown outcome stops the route
          </UnderstandLink>{" "}
          <UnderstandLink conceptId="delivery-guarantees">
            At-least-once delivery and the duplicate-send trade-off
          </UnderstandLink>
        </p>
      ) : null}

      {result.attempts.length > 0 ? (
        <ol className="attempt-list" aria-label="Simulated provider attempt history">
          {result.attempts.map((attempt) => (
            <AttemptEntry
              key={`${attempt.providerId}-${attempt.attemptNumber}`}
              attempt={attempt}
            />
          ))}
        </ol>
      ) : (
        <p className="muted-message">No provider was attempted.</p>
      )}
    </section>
  );
}

function AttemptEntry({ attempt }: { attempt: AttemptHistoryEntry }) {
  return (
    <li className={`attempt-entry outcome-${attempt.outcome}`}>
      <div className="attempt-marker" aria-hidden="true">
        {attempt.attemptNumber}
      </div>
      <div>
        <div className="attempt-title">
          <h3>{attempt.providerName}</h3>
          <span className="attempt-outcome">{OUTCOME_LABELS[attempt.outcome]}</span>
        </div>
        <p className="attempt-state">
          <span className="attempt-state-label">Delivery state</span>
          {deliveryStateLabel(attempt.deliveryState)}
        </p>
        <p className="attempt-state">
          <span className="attempt-state-label">Failure category</span>
          {FAILURE_CATEGORY_LABELS[attempt.failureCategory]}
        </p>
        {attempt.latencyMs === null ? null : (
          <p className="attempt-state">
            <span className="attempt-state-label">Simulated response time</span>
            {attempt.latencyMs} ms
          </p>
        )}
        {attempt.providerAttemptNumber > 1 ? (
          <p className="attempt-state">
            <span className="attempt-state-label">Provider attempt</span>
            {attempt.providerAttemptNumber}
            {attempt.retryDelayMs === null ? null : ` after a ${attempt.retryDelayMs} ms backoff`}
          </p>
        ) : null}
        {attempt.idempotencyProtected ? (
          <p className="attempt-state">
            <span className="attempt-state-label">Idempotency</span>
            Protected by the provider&apos;s idempotency key
          </p>
        ) : null}
        {attempt.circuitState === "half-open" ? (
          <p className="attempt-state">
            <span className="attempt-state-label">Circuit</span>
            Recovery probe after the cool-down
          </p>
        ) : null}
        <p>{attempt.message}</p>
        <p className="attempt-decision">{attempt.decisionReason}</p>
      </div>
    </li>
  );
}

/**
 * The delivery state of an attempt, with a glossary link when the state uses a word the interface
 * does not explain elsewhere.
 */
function deliveryStateLabel(state: DeliveryState): ReactNode {
  const label = DELIVERY_STATE_LABELS[state];
  const glossaryId = DELIVERY_STATE_GLOSSARY[state];
  return glossaryId ? <GlossaryTerm entryId={glossaryId}>{label}</GlossaryTerm> : label;
}
