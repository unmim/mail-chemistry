// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The mechanical checks behind the visual polish of the interface.
 *
 * The layout, the adaptive cards, and the motion rules are plain CSS, so these checks read the
 * stylesheet directly. They guard the two things a later style change could quietly undo: the
 * launch controls stay beside the starting points on a wide screen, and the motion stays a
 * decoration that reduced motion removes completely.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const CSS_PATH = path.resolve(import.meta.dirname, "../../../src/app/globals.css");

/** The stylesheet of the interface. */
const css = readFileSync(CSS_PATH, "utf8");

/** Reads the declarations of the first rule with the given selector. */
function rule(selector: string): string | undefined {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1];
}

/** Reads the body of a media query. */
function media(query: string): string | undefined {
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`@media\\s*\\(\\s*${escaped}\\s*\\)\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1];
}

describe("the laboratory workbench", () => {
  it("puts the scenario and run controls beside the starting points on a wide screen", () => {
    const workbench = rule(".control-workbench");

    expect(workbench).toMatch(/display:\s*grid/);
    expect(workbench).toMatch(/grid-template-columns:/);
  });

  it("stacks the workbench and the setup columns as the viewport narrows", () => {
    expect(media("max-width: 1040px")).toMatch(
      /\.control-workbench\s*\{[^}]*grid-template-columns:\s*1fr/,
    );
    expect(media("max-width: 700px")).toMatch(
      /\.control-setup\s*\{[^}]*grid-template-columns:\s*1fr/,
    );
  });

  it("arranges the starting points and challenges as adaptive cards", () => {
    const list = rule(".preset-list");

    expect(list).toMatch(/display:\s*grid/);
    expect(list).toMatch(
      /grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(min\(100%,\s*15rem\),\s*1fr\)\)/,
    );
  });

  it("aligns the card actions to the bottom so every row reads as one bench", () => {
    const card = rule(".preset-card");
    const action = rule(".preset-card button");

    expect(card).toMatch(/display:\s*flex/);
    expect(card).toMatch(/flex-direction:\s*column/);
    expect(action).toMatch(/margin-top:\s*auto/);
  });
});

describe("the motion of the interface", () => {
  it("reveals the result and the message flow with a short settle animation", () => {
    expect(css).toMatch(/@keyframes\s+settle\s*\{/);
    expect(css).toMatch(/\.result-summary[\s\S]{0,120}?animation:\s*settle/);
    expect(css).toMatch(/\.timeline-entry\s*\{[^}]*animation:\s*settle/);
  });

  it("keeps every timeline entry at its final state even without animation", () => {
    const keyframes = css.match(/@keyframes\s+settle\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";

    expect(css).toMatch(/\.timeline-entry\s*\{[^}]*animation:\s*settle[^;]*\bboth\b/);
    expect(keyframes).toMatch(/to\s*\{[^}]*opacity:\s*1/);
  });

  it("removes the animation duration and every delay when motion is reduced", () => {
    const reduced = media("prefers-reduced-motion: reduce");

    expect(reduced).toMatch(/animation-duration:\s*0\.01ms\s*!important/);
    expect(reduced).toMatch(/animation-delay:\s*0s\s*!important/);
    expect(reduced).toMatch(/transition-duration:\s*0\.01ms\s*!important/);
    expect(reduced).toMatch(/transition-delay:\s*0s\s*!important/);
  });
});
