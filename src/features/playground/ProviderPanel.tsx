// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { getDefaultProviderBehavior } from "@/lib/providers/catalog";
import { sameBehaviorProfile } from "@/lib/simulation/behavior-profile";
import type { ProviderConfig } from "@/lib/simulation/types";
import { GlossaryTerm } from "@/features/playground/GlossaryTerm";
import { UnderstandLink } from "@/features/playground/UnderstandLink";

interface ProviderPanelProps {
  providers: readonly ProviderConfig[];
  onToggle: (providerId: string) => void;
  onMove: (providerId: string, direction: "earlier" | "later") => void;
  /** Whether the learner may switch a provider on or off. */
  canToggle?: boolean;
  /** Whether the learner may change the priority order. */
  canReorder?: boolean;
}

export function ProviderPanel({
  providers,
  onToggle,
  onMove,
  canToggle = true,
  canReorder = true,
}: ProviderPanelProps) {
  const orderedProviders = [...providers].sort((left, right) => left.priority - right.priority);

  return (
    <section className="panel" aria-labelledby="provider-panel-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Route</p>
          <h2 id="provider-panel-heading">Simulated providers</h2>
        </div>
        <span className="count-badge">{orderedProviders.length} providers</span>
      </div>
      <p className="panel-intro">
        Lower <GlossaryTerm entryId="priority">priority</GlossaryTerm> numbers are attempted first.
        Disabled providers are skipped without an attempt, and the route only moves to a{" "}
        <GlossaryTerm entryId="fallback">fallback provider</GlossaryTerm> after a definitive,
        non-delivering outcome.
      </p>
      <p className="field-help">
        <UnderstandLink conceptId="primary-and-fallback">
          Why a primary provider and its fallbacks are ordered this way
        </UnderstandLink>
      </p>

      <ol className="provider-list" aria-label="Provider priority order">
        {orderedProviders.map((provider, index) => (
          <li className="provider-row" key={provider.id}>
            <div className="provider-order" aria-hidden="true">
              {index + 1}
            </div>
            <div className="provider-details">
              <div className="provider-title-line">
                <h3>{provider.name}</h3>
                <span className="simulation-chip">Simulated</span>
                {isCustomProfile(provider) ? (
                  <span className="simulation-chip profile-chip">Custom profile</span>
                ) : null}
              </div>
              <p>{provider.description}</p>
              {provider.behavior ? (
                <p className="provider-profile">
                  Simulated profile: {formatPercent(provider.behavior.availability)} reachable,{" "}
                  {formatPercent(provider.behavior.reliability)} delivery confirmation,{" "}
                  {provider.behavior.latency.minMs} to {provider.behavior.latency.maxMs} ms
                </p>
              ) : null}
              <span className="priority-label">Priority {provider.priority}</span>
            </div>
            <div className="provider-actions">
              <label className="toggle-label">
                <input
                  type="checkbox"
                  aria-label={`${provider.enabled ? "Enabled" : "Disabled"}: ${provider.name}`}
                  checked={provider.enabled}
                  disabled={!canToggle}
                  onChange={() => onToggle(provider.id)}
                />
                <span>{provider.enabled ? "Enabled" : "Disabled"}</span>
              </label>
              <div
                className="move-actions"
                role="group"
                aria-label={`Change ${provider.name} priority`}
              >
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => onMove(provider.id, "earlier")}
                  disabled={!canReorder || index === 0}
                  aria-label={`Move ${provider.name} earlier`}
                >
                  <span aria-hidden="true">↑</span>
                </button>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => onMove(provider.id, "later")}
                  disabled={!canReorder || index === orderedProviders.length - 1}
                  aria-label={`Move ${provider.name} later`}
                >
                  <span aria-hidden="true">↓</span>
                </button>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Formats a simulated probability as a readable percentage. */
function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/** Whether the provider's profile differs from the catalog's own profile. */
function isCustomProfile(provider: ProviderConfig): boolean {
  return !sameBehaviorProfile(provider.behavior, getDefaultProviderBehavior(provider.id));
}
