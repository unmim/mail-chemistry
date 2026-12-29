// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The versioned run-history document format.
 *
 * A run-history document names its format and its format version and carries the named runs the
 * user kept. The version travels with the data, so an old file is never silently reinterpreted as
 * a new one, and every parsed document is validated field by field before it can be read.
 */

import {
  readArray,
  readBoolean,
  readDocumentPayload,
  readInteger,
  readRecord,
  readString,
  SimulationDocumentError,
} from "@/lib/simulation/document";
import { readBehaviorProfile } from "@/lib/simulation/behavior-reader";
import { parseResultPayload } from "@/lib/simulation/result-format";
import { PROVIDER_CAPABILITIES } from "@/lib/providers/types";
import type { KeptRun, RunConfiguration } from "@/lib/simulation/run-history";
import type { ProviderConfig } from "@/lib/simulation/types";

export const RUN_HISTORY_DOCUMENT_FORMAT = "mail-chemistry.run-history";
export const RUN_HISTORY_FORMAT_VERSION = "1.0.0";

/** The shape of a serialized run-history document. */
export interface RunHistoryDocument {
  format: typeof RUN_HISTORY_DOCUMENT_FORMAT;
  formatVersion: string;
  history: { runs: KeptRun[] };
}

const MAX_RUNS = 10;
const MAX_PROVIDERS = 20;
const MAX_ID_LENGTH = 100;
const MAX_NAME_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 500;

/**
 * Wraps the kept runs in their versioned document.
 *
 * The runs are read back through the strict parser, so the document is canonical: the same runs
 * always produce the same fields in the same order, and a run that does not match the format
 * produces an explicit error instead of a broken document.
 */
export function serializeRunHistory(runs: readonly KeptRun[]): RunHistoryDocument {
  const document: RunHistoryDocument = {
    format: RUN_HISTORY_DOCUMENT_FORMAT,
    formatVersion: RUN_HISTORY_FORMAT_VERSION,
    history: { runs: [...runs] },
  };

  try {
    return { ...document, history: { runs: parseRuns(document.history.runs) } };
  } catch (error: unknown) {
    throw new SimulationDocumentError(
      `The run history cannot be serialized: ${error instanceof Error ? error.message : "unknown problem"}`,
    );
  }
}

/**
 * Reads a run-history document.
 *
 * The function throws a `SimulationDocumentError` for a malformed, unsupported, or invalid
 * document. It never returns a partially valid history.
 */
export function parseRunHistory(raw: string): KeptRun[] {
  const payload = readDocumentPayload(
    raw,
    RUN_HISTORY_DOCUMENT_FORMAT,
    RUN_HISTORY_FORMAT_VERSION,
    "history",
  );
  return parseRuns(payload.runs);
}

function parseRuns(value: unknown): KeptRun[] {
  return readArray(value, "run history runs", MAX_RUNS).map((run, index) =>
    parseRun(run, `run history run ${index + 1}`),
  );
}

function parseRun(value: unknown, label: string): KeptRun {
  const run = readRecord(value, label);
  const configuration = readRecord(run.configuration, `${label} configuration`);

  return {
    id: readString(run.id, `${label} id`, MAX_ID_LENGTH),
    name: readString(run.name, `${label} name`, MAX_NAME_LENGTH),
    configuration: parseConfiguration(configuration, `${label} configuration`),
    result: parseResultPayload(readRecord(run.result, `${label} result`)),
  };
}

function parseConfiguration(payload: Record<string, unknown>, label: string): RunConfiguration {
  const retryPolicy = readRecord(payload.retryPolicy, `${label} retry policy`);
  const circuitPolicy = readRecord(payload.circuitPolicy, `${label} circuit policy`);

  return {
    scenarioId: readString(payload.scenarioId, `${label} scenario id`, MAX_ID_LENGTH),
    providers: readArray(payload.providers, `${label} providers`, MAX_PROVIDERS).map(
      (provider, index) => parseProvider(provider, `${label} provider ${index + 1}`),
    ),
    seed: readInteger(payload.seed, `${label} seed`, 0),
    retryPolicy: {
      maxRetries: readInteger(retryPolicy.maxRetries, `${label} retry limit`, 0),
      backoffMs: readInteger(retryPolicy.backoffMs, `${label} retry backoff`, 0),
      jitterMs: readInteger(retryPolicy.jitterMs, `${label} retry jitter`, 0),
      retryAmbiguousWithIdempotency: readBoolean(
        retryPolicy.retryAmbiguousWithIdempotency,
        `${label} idempotency-protected retry`,
      ),
    },
    circuitPolicy: {
      enabled: readBoolean(circuitPolicy.enabled, `${label} circuit breaker setting`),
      failureThreshold: readInteger(
        circuitPolicy.failureThreshold,
        `${label} circuit failure threshold`,
        1,
      ),
      recoveryTimeoutMs: readInteger(
        circuitPolicy.recoveryTimeoutMs,
        `${label} circuit recovery timeout`,
        0,
      ),
      successThreshold: readInteger(
        circuitPolicy.successThreshold,
        `${label} circuit success threshold`,
        1,
      ),
    },
  };
}

function parseProvider(value: unknown, label: string): ProviderConfig {
  const provider = readRecord(value, label);
  const capabilities = readArray(provider.capabilities, `${label} capabilities`, 20).map(
    (capability, index) => {
      const text = readString(capability, `${label} capability ${index + 1}`, MAX_ID_LENGTH);
      if (!PROVIDER_CAPABILITIES.includes(text as (typeof PROVIDER_CAPABILITIES)[number])) {
        throw new SimulationDocumentError(`${label} uses an unknown capability.`);
      }
      return text as (typeof PROVIDER_CAPABILITIES)[number];
    },
  );

  const providerConfig: ProviderConfig = {
    id: readString(provider.id, `${label} id`, MAX_ID_LENGTH),
    name: readString(provider.name, `${label} name`, MAX_NAME_LENGTH),
    description: readString(provider.description, `${label} description`, MAX_DESCRIPTION_LENGTH),
    enabled: readBoolean(provider.enabled, `${label} enabled`),
    priority: readInteger(provider.priority, `${label} priority`, 1),
    capabilities,
  };

  if (provider.behavior === undefined || provider.behavior === null) {
    return providerConfig;
  }

  const behavior = readBehaviorProfile(provider.behavior, `${label} behavior profile`);
  if (!behavior.ok) {
    throw new SimulationDocumentError(behavior.issues.join(" "));
  }

  return { ...providerConfig, behavior: behavior.profile };
}
