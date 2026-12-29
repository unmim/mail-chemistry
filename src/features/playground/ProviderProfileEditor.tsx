// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The behavior profiles of the route.
 *
 * The panel shows one entry per provider and lets the user edit the profile that decides how the
 * simulated provider behaves. The panel never decides an outcome itself: the engine remains the
 * only place a simulated attempt is resolved.
 */

import { getDefaultProviderBehavior } from "@/lib/providers/catalog";
import { sameBehaviorProfile } from "@/lib/simulation/behavior-profile";
import type { ProviderConfig } from "@/lib/simulation/types";
import { ProviderProfileFields } from "@/features/playground/ProviderProfileFields";
import { summarizeProfile, type ProfileControlValues } from "@/features/playground/profile-values";
import { UnderstandLink } from "@/features/playground/UnderstandLink";

interface ProviderProfileEditorProps {
  providers: readonly ProviderConfig[];
  drafts: Readonly<Record<string, ProfileControlValues>>;
  issues: Readonly<Record<string, string>>;
  /** Whether the selected scenario resolves its outcomes from the profiles. */
  behaviorScenario: boolean;
  onChange: (providerId: string, values: ProfileControlValues) => void;
  onReset: (providerId: string) => void;
}

export function ProviderProfileEditor({
  providers,
  drafts,
  issues,
  behaviorScenario,
  onChange,
  onReset,
}: ProviderProfileEditorProps) {
  const editableProviders = providers.filter((provider) => provider.behavior !== undefined);

  return (
    <section className="panel" aria-labelledby="provider-profile-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Providers</p>
          <h2 id="provider-profile-heading">Simulated provider profiles</h2>
        </div>
        <span className="simulation-chip">Simulation only</span>
      </div>
      <p className="panel-intro">
        A profile describes how a simulated provider behaves: how reachable it is, how often a
        reachable attempt confirms the simulated delivery, which failures it produces, how long it
        takes to answer, and how much traffic it accepts.
      </p>
      <p className="field-help">
        {behaviorScenario
          ? "The selected scenario resolves its outcomes from these profiles, so an edit changes the next run."
          : 'The selected scenario pins every outcome, so an edited profile does not change this scenario\'s run. Choose "Provider behavior decides every outcome" to see the profile at work.'}
      </p>
      <p className="field-help">
        An edited profile never changes the failover safety rule. A provider that accepts the
        message without confirming the delivery, and an outcome that stays unknown, still stop the
        route because a second attempt could deliver the message twice.
      </p>
      <p className="field-help">
        <UnderstandLink conceptId="rate-limits-and-quotas">
          How rate limits and quotas differ in practice
        </UnderstandLink>
      </p>

      <ul className="profile-list">
        {editableProviders.map((provider) => {
          const values = drafts[provider.id];
          if (!values) {
            return null;
          }
          const defaultBehavior = getDefaultProviderBehavior(provider.id);
          const isEdited = !sameBehaviorProfile(provider.behavior, defaultBehavior);

          return (
            <li className="profile-item" key={provider.id}>
              <details className="profile-details">
                <summary>
                  <span className="profile-summary-name">{provider.name}</span>
                  <span className="profile-summary-values">{summarizeProfile(values)}</span>
                </summary>
                <ProviderProfileFields
                  provider={provider}
                  values={values}
                  issue={issues[provider.id]}
                  isEdited={isEdited}
                  onChange={(next) => onChange(provider.id, next)}
                  onReset={() => onReset(provider.id)}
                />
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
