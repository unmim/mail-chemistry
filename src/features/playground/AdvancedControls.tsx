// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The advanced controls of the playground.
 *
 * The component renders the seed, the retry policy, and the circuit breaker. A running challenge
 * may withhold some of them, so a control the challenge does not allow is not rendered at all —
 * the interface never offers a control that the challenge has taken away.
 */

import type { ChallengeControl } from "@/lib/simulation/challenge";
import {
  CircuitBreakerControl,
  RetryPolicyControl,
  SeedControl,
} from "@/features/playground/ExperimentControls";
import type { ExperimentControls } from "@/features/playground/useExperimentControls";

export interface AdvancedControlsProps {
  /** The state of the experiment controls. */
  controls: ExperimentControls;
  /** The controls a running challenge allows, or `null` when no challenge is running. */
  allowedControls: readonly ChallengeControl[] | null;
  /** Reports that a control changed, so the playground can clear the current result. */
  onChange: (change: () => void) => void;
}

export function AdvancedControls({ controls, allowedControls, onChange }: AdvancedControlsProps) {
  const allows = (control: ChallengeControl): boolean =>
    allowedControls === null || allowedControls.includes(control);

  return (
    <>
      {allows("seed") ? (
        <SeedControl
          seedText={controls.values.seedText}
          onSeedTextChange={(text) => onChange(() => controls.setSeedText(text))}
        />
      ) : null}
      {allows("retry-policy") ? (
        <RetryPolicyControl
          retryLimitText={controls.values.retryLimitText}
          backoffText={controls.values.backoffText}
          jitterText={controls.values.jitterText}
          retryAmbiguous={controls.values.retryAmbiguous}
          onRetryLimitTextChange={(text) => onChange(() => controls.setRetryLimitText(text))}
          onBackoffTextChange={(text) => onChange(() => controls.setBackoffText(text))}
          onJitterTextChange={(text) => onChange(() => controls.setJitterText(text))}
          onRetryAmbiguousChange={(value) => onChange(() => controls.setRetryAmbiguous(value))}
        />
      ) : null}
      {allows("circuit-breaker") ? (
        <CircuitBreakerControl
          enabled={controls.values.circuitEnabled}
          failureThresholdText={controls.values.failureThresholdText}
          recoveryTimeoutText={controls.values.recoveryTimeoutText}
          successThresholdText={controls.values.successThresholdText}
          onEnabledChange={(value) => onChange(() => controls.setCircuitEnabled(value))}
          onFailureThresholdTextChange={(text) =>
            onChange(() => controls.setFailureThresholdText(text))
          }
          onRecoveryTimeoutTextChange={(text) =>
            onChange(() => controls.setRecoveryTimeoutText(text))
          }
          onSuccessThresholdTextChange={(text) =>
            onChange(() => controls.setSuccessThresholdText(text))
          }
        />
      ) : null}
    </>
  );
}
