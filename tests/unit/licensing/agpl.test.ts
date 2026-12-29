// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { describe, expect, it } from "vitest";
import {
  AGPL_LICENSE_NAME,
  AGPL_LICENSE_URL,
  AGPL_SPDX_IDENTIFIER,
  PROJECT_COPYRIGHT,
  PROJECT_REPOSITORY_URL,
  getLegalNotice,
} from "@/lib/licensing/agpl";

describe("AGPL legal notice", () => {
  it("states the copyright notice required by AGPL section 0", () => {
    expect(getLegalNotice().copyright).toBe(PROJECT_COPYRIGHT);
    expect(PROJECT_COPYRIGHT).toMatch(/Copyright \(C\) \d{4}/);
  });

  it("states the absence of warranty required by AGPL section 0", () => {
    expect(getLegalNotice().warranty).toContain("WITHOUT ANY WARRANTY");
  });

  it("states the right to convey the work under the license required by AGPL section 0", () => {
    expect(getLegalNotice().conveyance).toMatch(/convey/i);
  });

  it("links to a copy of the license and to the corresponding source", () => {
    const notice = getLegalNotice();

    expect(notice.licenseName).toBe(AGPL_LICENSE_NAME);
    expect(notice.licenseUrl).toBe(AGPL_LICENSE_URL);
    expect(notice.sourceUrl).toBe(PROJECT_REPOSITORY_URL);
    expect(notice.sourceUrl).toMatch(/^https:\/\//);
  });

  it("uses an SPDX identifier consistent with the license choice", () => {
    expect(AGPL_SPDX_IDENTIFIER).toBe("AGPL-3.0-or-later");
  });
});
