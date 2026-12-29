// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

"use client";

/**
 * A glossary term in the running text.
 *
 * The term is a button that reveals its definition in place. The button carries the expanded state,
 * so a screen reader announces that the definition is collapsed or expanded, and the definition
 * itself is a note next to the term. The component is presentational: it shows the glossary's own
 * text and never changes anything about the simulation.
 */

import { useId, useState, type ReactNode } from "react";
import { getGlossaryEntry } from "@/features/playground/glossary";

interface GlossaryTermProps {
  /** The identifier of the glossary entry. */
  entryId: string;
  /** The visible text of the term. Defaults to the entry's own term. */
  children?: ReactNode;
}

export function GlossaryTerm({ entryId, children }: GlossaryTermProps) {
  const [open, setOpen] = useState(false);
  const definitionId = useId();
  const entry = getGlossaryEntry(entryId);

  if (!entry) {
    // An unknown identifier is a programming mistake, not something a user can cause. The term is
    // shown as plain text so the sentence still reads, and the glossary test fails loudly.
    return <>{children ?? entryId}</>;
  }

  return (
    <span className="glossary-term">
      <button
        type="button"
        className="glossary-link"
        aria-expanded={open}
        aria-controls={definitionId}
        onClick={() => setOpen((current) => !current)}
      >
        {children ?? entry.term}
        <span className="visually-hidden"> — glossary definition</span>
      </button>
      <span className="glossary-definition" id={definitionId} role="note" hidden={!open}>
        <strong className="glossary-term-name">{entry.term}</strong>
        {entry.definition} {entry.inThisPlayground}
      </span>
    </span>
  );
}
