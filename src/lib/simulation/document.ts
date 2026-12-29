// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The shared parts of the versioned simulation documents.
 *
 * A document is a JSON object with a `format` name and a `formatVersion`, so a file always says
 * what it is and which version of the format it follows. The version travels with the data: an
 * unsupported version is an explicit error, never a silent reinterpretation.
 *
 * Everything in this module treats its input as untrusted: a parsed document is bounded and
 * checked before any of it reaches the engine.
 */

export const SCENARIO_DOCUMENT_FORMAT = "mail-chemistry.scenario";
export const RESULT_DOCUMENT_FORMAT = "mail-chemistry.result";
export const CHALLENGE_DOCUMENT_FORMAT = "mail-chemistry.challenge";

/** The only format version this build reads and writes. */
export const SCENARIO_FORMAT_VERSION = "1.0.0";
export const RESULT_FORMAT_VERSION = "1.0.0";
export const CHALLENGE_FORMAT_VERSION = "1.0.0";

/** The largest document this build accepts, in characters. */
export const MAX_DOCUMENT_LENGTH = 2_000_000;

/** The deepest object or array nesting a document may use. */
export const MAX_DOCUMENT_DEPTH = 64;

/** The error every document problem produces. */
export class SimulationDocumentError extends Error {
  readonly issues: readonly string[];

  constructor(message: string, issues: readonly string[] = [message]) {
    super(message);
    this.name = "SimulationDocumentError";
    this.issues = issues;
  }
}

/**
 * Reads the envelope of a document and returns its payload.
 *
 * The function rejects anything that is not a document of the expected format and version, so a
 * caller never receives a partially trusted object.
 */
export function readDocumentPayload(
  raw: string,
  expectedFormat: string,
  expectedVersion: string,
  payloadKey: string,
): Record<string, unknown> {
  if (raw.length === 0) {
    throw new SimulationDocumentError("The document is empty.");
  }
  if (raw.length > MAX_DOCUMENT_LENGTH) {
    throw new SimulationDocumentError(
      `The document is larger than the supported limit of ${MAX_DOCUMENT_LENGTH} characters.`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new SimulationDocumentError("The document is not valid JSON.");
  }

  assertNoDuplicateKeys(raw);

  const document = readRecord(parsed, "document");
  if (document.format !== expectedFormat) {
    throw new SimulationDocumentError(`The document is not a ${expectedFormat} document.`);
  }
  if (document.formatVersion !== expectedVersion) {
    throw new SimulationDocumentError(
      `The document uses format version ${String(document.formatVersion)}, but this build supports version ${expectedVersion}.`,
    );
  }

  const payload = document[payloadKey];
  if (payload === undefined) {
    throw new SimulationDocumentError(`The document has no ${payloadKey}.`);
  }
  return readRecord(payload, payloadKey);
}

/**
 * Rejects duplicate object keys and excessive nesting in an already valid JSON document.
 *
 * `JSON.parse` silently keeps the last of two duplicate keys, so a hostile document could hide an
 * unacceptable value behind an acceptable one. The scanner runs after `JSON.parse` has accepted the
 * syntax, walks the same structure, and reports duplicates and nesting beyond the limit explicitly.
 */
function assertNoDuplicateKeys(raw: string): void {
  let index = 0;
  let depth = 0;

  function skipWhitespace(): void {
    while (index < raw.length) {
      const char = raw[index];
      if (char === " " || char === "\t" || char === "\n" || char === "\r") {
        index += 1;
      } else {
        break;
      }
    }
  }

  function enter(): void {
    depth += 1;
    if (depth > MAX_DOCUMENT_DEPTH) {
      throw new SimulationDocumentError(
        `The document is nested more than the supported ${MAX_DOCUMENT_DEPTH} levels.`,
      );
    }
  }

  function parseString(): string {
    const start = index;
    index += 1;
    while (index < raw.length) {
      const char = raw[index];
      if (char === "\\") {
        index += 2;
        continue;
      }
      index += 1;
      if (char === '"') {
        break;
      }
    }
    try {
      return JSON.parse(raw.slice(start, index)) as string;
    } catch {
      return "";
    }
  }

  function parsePrimitive(): void {
    while (index < raw.length) {
      const char = raw[index];
      if (
        char === undefined ||
        char === "," ||
        char === "]" ||
        char === "}" ||
        char === " " ||
        char === "\t" ||
        char === "\n" ||
        char === "\r"
      ) {
        break;
      }
      index += 1;
    }
  }

  function parseValue(): void {
    skipWhitespace();
    const char = raw[index];
    if (char === "{") {
      parseObject();
    } else if (char === "[") {
      parseArray();
    } else if (char === '"') {
      parseString();
    } else {
      parsePrimitive();
    }
  }

  function parseArray(): void {
    enter();
    index += 1;
    skipWhitespace();
    if (raw[index] === "]") {
      index += 1;
      depth -= 1;
      return;
    }
    while (index < raw.length) {
      parseValue();
      skipWhitespace();
      if (raw[index] === ",") {
        index += 1;
        continue;
      }
      if (raw[index] === "]") {
        index += 1;
        depth -= 1;
      }
      return;
    }
  }

  function parseObject(): void {
    enter();
    index += 1;
    const keys = new Set<string>();
    skipWhitespace();
    if (raw[index] === "}") {
      index += 1;
      depth -= 1;
      return;
    }
    while (index < raw.length) {
      skipWhitespace();
      if (raw[index] !== '"') {
        return;
      }
      const key = parseString();
      if (keys.has(key)) {
        throw new SimulationDocumentError(`The document has more than one "${key}" field.`);
      }
      keys.add(key);
      skipWhitespace();
      if (raw[index] !== ":") {
        return;
      }
      index += 1;
      parseValue();
      skipWhitespace();
      if (raw[index] === ",") {
        index += 1;
        continue;
      }
      if (raw[index] === "}") {
        index += 1;
        depth -= 1;
      }
      return;
    }
  }

  parseValue();
}

export function readRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new SimulationDocumentError(`The ${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

export function readArray(value: unknown, label: string, maximum: number): unknown[] {
  if (!Array.isArray(value)) {
    throw new SimulationDocumentError(`The ${label} must be an array.`);
  }
  if (value.length > maximum) {
    throw new SimulationDocumentError(
      `The ${label} has more than the supported ${maximum} entries.`,
    );
  }
  return value;
}

export function readString(value: unknown, label: string, maximum: number): string {
  if (typeof value !== "string") {
    throw new SimulationDocumentError(`The ${label} must be a string.`);
  }
  if (value.length > maximum) {
    throw new SimulationDocumentError(
      `The ${label} is longer than the supported ${maximum} characters.`,
    );
  }
  return value;
}

export function readBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") {
    throw new SimulationDocumentError(`The ${label} must be true or false.`);
  }
  return value;
}

export function readInteger(value: unknown, label: string, minimum: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < minimum) {
    throw new SimulationDocumentError(
      `The ${label} must be a whole number of at least ${minimum}.`,
    );
  }
  return value;
}

export function readPositiveNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new SimulationDocumentError(`The ${label} must be a positive number.`);
  }
  return value;
}

export function readNullableInteger(value: unknown, label: string, minimum: number): number | null {
  if (value === null) {
    return null;
  }
  return readInteger(value, label, minimum);
}

/** Reads a nullable random draw in the half-open interval [0, 1). */
export function readNullableUnitInterval(value: unknown, label: string): number | null {
  if (value === null) {
    return null;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value >= 1) {
    throw new SimulationDocumentError(
      `The ${label} must be a number from 0 (inclusive) to 1 (exclusive).`,
    );
  }
  return value;
}

export function readEnum<T extends string>(
  value: unknown,
  label: string,
  allowed: readonly T[],
): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new SimulationDocumentError(`The ${label} must be one of: ${allowed.join(", ")}.`);
  }
  return value as T;
}
