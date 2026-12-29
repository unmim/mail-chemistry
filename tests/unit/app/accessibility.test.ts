// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The mechanical part of the accessibility review.
 *
 * The checks here are the ones a machine can make honestly: the contrast ratio of every text pair
 * the interface uses, the presence of a visible focus indicator, the reduced-motion rule, and the
 * reflow rules of the narrow viewport. A screen-reader pass and a zoom pass still need a human and
 * a pair of eyes; `ACCESSIBILITY.md` records both what these checks cover and what they do not.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const CSS_PATH = path.resolve(import.meta.dirname, "../../../src/app/globals.css");

/** The stylesheet of the interface. */
const css = readFileSync(CSS_PATH, "utf8");

/** Reads the custom properties of the `:root` block. */
function cssVariables(stylesheet: string): Map<string, string> {
  const root = stylesheet.match(/:root\s*\{([\s\S]*?)\}/);
  if (!root?.[1]) {
    throw new Error("The stylesheet has no :root block.");
  }

  const variables = new Map<string, string>();
  for (const match of root[1].matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    const name = match[1];
    const value = match[2];
    if (name !== undefined && value !== undefined) {
      variables.set(`--${name}`, value.toLowerCase());
    }
  }
  return variables;
}

const variables = cssVariables(css);

/** Reads one custom property, and fails loudly when it is missing. */
function color(variable: string): string {
  const value = variables.get(variable);
  if (!value) {
    throw new Error(`The stylesheet has no ${variable} variable.`);
  }
  return value;
}

/** The relative luminance of a color, as the WCAG contrast formula defines it. */
function relativeLuminance(hex: string): number {
  const red = channel(hex, 1);
  const green = channel(hex, 3);
  const blue = channel(hex, 5);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The linearized value of one color channel. */
function channel(hex: string, offset: number): number {
  const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** The contrast ratio of two colors, from 1 to 21. */
function contrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/** Every text pair the interface renders. */
const TEXT_PAIRS: ReadonlyArray<{ foreground: string; background: string; where: string }> = [
  { foreground: "--ink", background: "--paper", where: "body text on the page" },
  { foreground: "--ink", background: "--panel", where: "body text inside a panel" },
  { foreground: "--muted", background: "--paper", where: "secondary text on the page" },
  { foreground: "--muted", background: "--panel", where: "secondary text inside a panel" },
  { foreground: "--accent-dark", background: "--panel", where: "a link inside a panel" },
  { foreground: "--accent-dark", background: "--paper", where: "a link on the page" },
  { foreground: "--accent-dark", background: "--accent-soft", where: "a glossary definition" },
  { foreground: "--danger", background: "--danger-soft", where: "a stop label" },
  { foreground: "--warning", background: "--warning-soft", where: "a note label" },
];

describe("the contrast of the interface", () => {
  it("meets the AA contrast ratio for every text pair", () => {
    for (const pair of TEXT_PAIRS) {
      const ratio = contrastRatio(color(pair.foreground), color(pair.background));

      expect(
        ratio,
        `${pair.where} (${pair.foreground} on ${pair.background})`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the accent readable on the panel as well", () => {
    const ratio = contrastRatio(color("--accent"), color("--panel"));

    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the focus indicator and the control borders visible against the page", () => {
    expect(contrastRatio(color("--focus"), color("--paper"))).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(color("--focus"), color("--panel"))).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(color("--control-border"), "#ffffff")).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(color("--control-border"), color("--panel"))).toBeGreaterThanOrEqual(3);
  });
});

describe("the focus indicator", () => {
  it("draws a visible outline for keyboard focus", () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:/);
  });

  it("keeps the outline offset from the control", () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline-offset:/);
  });

  it("never removes the outline without a replacement", () => {
    expect(css).not.toMatch(/outline:\s*(none|0)\s*;/);
  });
});

describe("the motion rules", () => {
  it("honors the reduced-motion preference", () => {
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  });

  it("removes the animation and the transition when motion is reduced", () => {
    const block = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/);

    expect(block?.[1]).toContain("animation-duration");
    expect(block?.[1]).toContain("transition-duration");
  });
});

describe("the reflow rules", () => {
  it("stacks the layout on a narrow viewport", () => {
    expect(css).toMatch(/@media\s*\(max-width:\s*560px\)/);
  });

  it("sizes the shell relative to the viewport", () => {
    expect(css).toMatch(/width:\s*min\(/);
  });

  it("never forces a minimum width that would overflow a narrow viewport", () => {
    const body = css.match(/\nbody\s*\{([^}]*)\}/);

    expect(body?.[1]).not.toMatch(/min-width/);
  });
});
