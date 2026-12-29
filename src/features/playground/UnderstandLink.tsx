// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * A link from the interface to a concept of the Understand layer.
 *
 * The link may only be placed where the interface actually uses the concept. It points at the
 * disclosure of that concept, which the panel opens when the location hash changes.
 */

import type { ReactNode } from "react";
import { getUnderstandConcept } from "@/features/playground/understand";

export interface UnderstandLinkProps {
  /** The identifier of the concept the link opens. */
  conceptId: string;
  /** The visible text of the link. */
  children: ReactNode;
}

export function UnderstandLink({ conceptId, children }: UnderstandLinkProps) {
  const concept = getUnderstandConcept(conceptId);

  if (!concept) {
    // An unknown identifier is a programming mistake, not something a user can cause. The text is
    // shown as plain text so the sentence still reads, and the understand test fails loudly.
    return <>{children}</>;
  }

  return (
    <a className="understand-link" href={`#understand-${concept.id}`}>
      {children}
    </a>
  );
}
