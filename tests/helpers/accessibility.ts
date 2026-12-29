// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The accessible name of a control.
 *
 * The function reads the name the way the accessibility tree does for the controls the interface
 * uses: an `aria-label`, an `aria-labelledby` target, or the text of the control. It is an
 * approximation of a screen reader's announcement, and `ACCESSIBILITY.md` records that a real
 * assistive-technology pass is still a human step.
 */
export function accessibleNameOf(control: HTMLElement): string {
  const label = control.getAttribute("aria-label");
  if (label) {
    return label.trim();
  }

  const labelledBy = control.getAttribute("aria-labelledby");
  if (labelledBy) {
    return labelledBy
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" ")
      .trim();
  }

  return (control.textContent ?? "").trim();
}

/**
 * The level of every heading of the document, in the order the document reads them.
 */
export function headingLevels(): number[] {
  return [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].map((heading) =>
    Number(heading.tagName.slice(1)),
  );
}
