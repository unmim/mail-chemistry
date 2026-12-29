// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The editable behavior profile of one simulated provider.
 *
 * The component is presentational: it reports what the user typed, and the playground decides
 * whether the text describes a profile the engine can use.
 */

import { ERROR_MIX_CATEGORIES, MAX_LATENCY_MS } from "@/lib/simulation/behavior-profile";
import type { ProviderConfig } from "@/lib/simulation/types";
import { GlossaryTerm } from "@/features/playground/GlossaryTerm";
import { FAILURE_CATEGORY_LABELS } from "@/features/playground/run-labels";
import type {
  ProfileControlValues,
  ProfileFailureValue,
} from "@/features/playground/profile-values";

interface ProviderProfileFieldsProps {
  provider: ProviderConfig;
  values: ProfileControlValues;
  issue?: string;
  isEdited: boolean;
  onChange: (values: ProfileControlValues) => void;
  onReset: () => void;
}

export function ProviderProfileFields({
  provider,
  values,
  issue,
  isEdited,
  onChange,
  onReset,
}: ProviderProfileFieldsProps) {
  const name = provider.name;

  function update<K extends keyof ProfileControlValues>(
    field: K,
    value: ProfileControlValues[K],
  ): void {
    onChange({ ...values, [field]: value });
  }

  function updateFailure(index: number, change: Partial<ProfileFailureValue>): void {
    const failures = values.failures.map((failure, position) =>
      position === index ? { ...failure, ...change } : failure,
    );
    onChange({ ...values, failures });
  }

  function addFailure(): void {
    const used = new Set(values.failures.map((failure) => failure.category));
    const category = ERROR_MIX_CATEGORIES.find((entry) => !used.has(entry)) ?? "network";
    onChange({ ...values, failures: [...values.failures, { category, weightText: "1" }] });
  }

  function removeFailure(index: number): void {
    onChange({ ...values, failures: values.failures.filter((_, position) => position !== index) });
  }

  return (
    <fieldset className="policy-fieldset profile-fieldset">
      <legend>{name} behavior profile</legend>
      {isEdited ? (
        <p className="profile-edited-note">
          This profile differs from the catalog&apos;s own profile for {name}.
        </p>
      ) : null}
      <p className="field-help">
        A profile describes how {name} behaves: its{" "}
        <GlossaryTerm entryId="availability">reachability</GlossaryTerm>, its{" "}
        <GlossaryTerm entryId="reliability">delivery confirmation rate</GlossaryTerm>, its{" "}
        <GlossaryTerm entryId="latency">latency</GlossaryTerm>, its{" "}
        <GlossaryTerm entryId="rate-limit">rate limit</GlossaryTerm>, its{" "}
        <GlossaryTerm entryId="quota">quota</GlossaryTerm>, and the{" "}
        <GlossaryTerm entryId="failure-mix">failure mix</GlossaryTerm> a reachable attempt can
        produce.
      </p>

      <div className="policy-grid">
        <ProfileNumber
          provider={name}
          label="Reachability percent"
          value={values.availabilityText}
          minimum={0}
          maximum={100}
          onChange={(value) => update("availabilityText", value)}
        />
        <ProfileNumber
          provider={name}
          label="Delivery confirmation percent"
          value={values.reliabilityText}
          minimum={0}
          maximum={100}
          onChange={(value) => update("reliabilityText", value)}
        />
        <ProfileNumber
          provider={name}
          label="Minimum latency in milliseconds"
          value={values.latencyMinText}
          minimum={0}
          maximum={MAX_LATENCY_MS}
          onChange={(value) => update("latencyMinText", value)}
        />
        <ProfileNumber
          provider={name}
          label="Maximum latency in milliseconds"
          value={values.latencyMaxText}
          minimum={0}
          maximum={MAX_LATENCY_MS}
          onChange={(value) => update("latencyMaxText", value)}
        />
      </div>

      <label className="toggle-label policy-toggle">
        <input
          type="checkbox"
          aria-label={`${name} throttles requests`}
          checked={values.rateLimitEnabled}
          onChange={(event) => update("rateLimitEnabled", event.target.checked)}
        />
        <span>{name} throttles requests</span>
      </label>
      {values.rateLimitEnabled ? (
        <div className="policy-grid">
          <ProfileNumber
            provider={name}
            label="Requests per window"
            value={values.rateLimitLimitText}
            minimum={0}
            maximum={1_000_000}
            onChange={(value) => update("rateLimitLimitText", value)}
          />
          <ProfileNumber
            provider={name}
            label="Rate-limit window in milliseconds"
            value={values.rateLimitWindowText}
            minimum={1}
            maximum={MAX_LATENCY_MS}
            onChange={(value) => update("rateLimitWindowText", value)}
          />
        </div>
      ) : null}

      <label className="toggle-label policy-toggle">
        <input
          type="checkbox"
          aria-label={`${name} limits the total number of messages`}
          checked={values.quotaEnabled}
          onChange={(event) => update("quotaEnabled", event.target.checked)}
        />
        <span>{name} limits the total number of messages</span>
      </label>
      {values.quotaEnabled ? (
        <div className="policy-grid">
          <ProfileNumber
            provider={name}
            label="Message quota"
            value={values.quotaLimitText}
            minimum={0}
            maximum={1_000_000}
            onChange={(value) => update("quotaLimitText", value)}
          />
        </div>
      ) : null}

      <div className="profile-mix">
        <p className="field-label">Failures a reachable attempt can produce</p>
        <ul className="profile-mix-list">
          {values.failures.map((failure, index) => (
            <li className="profile-mix-row" key={`${failure.category}-${index}`}>
              <select
                aria-label={`${name} failure ${index + 1} category`}
                value={failure.category}
                onChange={(event) =>
                  updateFailure(index, {
                    category: event.target.value as ProfileFailureValue["category"],
                  })
                }
              >
                {ERROR_MIX_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {FAILURE_CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
              <input
                aria-label={`${name} failure ${index + 1} weight`}
                className="seed-input"
                type="number"
                inputMode="decimal"
                min={0}
                step={0.5}
                value={failure.weightText}
                onChange={(event) => updateFailure(index, { weightText: event.target.value })}
              />
              <button
                type="button"
                className="text-button"
                aria-label={`Remove ${name} failure ${index + 1}`}
                onClick={() => removeFailure(index)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="secondary-button" onClick={addFailure}>
          Add a failure
        </button>
        <p className="field-help">
          The weights are relative: a weight of 2 is twice as likely as a weight of 1. A failure the
          provider accepts but never confirms, and a failure that leaves the outcome unknown, both
          stop the route because a second attempt could deliver the message twice.
        </p>
      </div>

      {issue ? (
        <p className="message message-error" role="alert">
          {name}: {issue}
        </p>
      ) : null}

      <button type="button" className="secondary-button" onClick={onReset}>
        Reset {name} to the catalog profile
      </button>
    </fieldset>
  );
}

interface ProfileNumberProps {
  provider: string;
  label: string;
  value: string;
  minimum: number;
  maximum: number;
  onChange: (value: string) => void;
}

function ProfileNumber({ provider, label, value, minimum, maximum, onChange }: ProfileNumberProps) {
  const accessibleName = `${provider} ${label.toLowerCase()}`;
  const id = `profile-${accessibleName.replace(/[^a-z0-9]+/g, "-")}`;

  return (
    <div className="scenario-controls">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="seed-input"
        type="number"
        inputMode="decimal"
        min={minimum}
        max={maximum}
        step={1}
        aria-label={accessibleName}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
