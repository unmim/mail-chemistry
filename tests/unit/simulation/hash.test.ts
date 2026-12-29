// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import { hashText } from "@/lib/simulation/hash";

describe("hashText", () => {
  it("produces the same hash for the same text", () => {
    expect(hashText("mail-chemistry")).toBe(hashText("mail-chemistry"));
  });

  it("produces a different hash for different text", () => {
    expect(hashText("mail-chemistry")).not.toBe(hashText("mail-chemistry!"));
  });

  it("produces a fixed-length hexadecimal hash", () => {
    expect(hashText("")).toMatch(/^[0-9a-f]{8}$/);
    expect(hashText("a longer configuration key")).toMatch(/^[0-9a-f]{8}$/);
  });

  it("never depends on an ambient random value", () => {
    const hashes = new Set(Array.from({ length: 5 }, () => hashText("mail-chemistry")));

    expect(hashes.size).toBe(1);
  });
});
