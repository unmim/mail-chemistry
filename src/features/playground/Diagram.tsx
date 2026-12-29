// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * A diagram of one mechanic.
 *
 * The diagram is drawn with semantic HTML instead of an image: the steps are an ordered list, the
 * ways out of a step are a nested list, and the role of a step is written as text. That way the
 * diagram reads the same to a screen reader, to a narrow viewport, and to a browser with no
 * graphics, and no part of it depends on colour.
 */

import type { Diagram, DiagramNodeKind } from "@/features/playground/diagrams";

/** The text that names the role of a node. */
const KIND_LABELS: Record<DiagramNodeKind, string> = {
  start: "Start",
  attempt: "Attempt",
  decision: "Decision",
  stop: "Stop",
  note: "Note",
};

export interface DiagramProps {
  /** The diagram to draw. */
  diagram: Diagram;
}

export function Diagram({ diagram }: DiagramProps) {
  return (
    <figure className="diagram" aria-label={diagram.title}>
      <figcaption className="diagram-caption">
        <span className="diagram-title">{diagram.title}</span>
        <span className="diagram-summary">{diagram.summary}</span>
      </figcaption>
      <ol className="diagram-flow">
        {diagram.nodes.map((node) => (
          <li key={node.id} className={`diagram-node diagram-node-${node.kind}`}>
            <p className="diagram-node-head">
              <span className="diagram-node-kind">{KIND_LABELS[node.kind]}</span>
              <span className="diagram-node-label">{node.label}</span>
            </p>
            <p className="diagram-node-detail">{node.detail}</p>
            {node.branches && node.branches.length > 0 ? (
              <ul className="diagram-branches">
                {node.branches.map((branch) => (
                  <li key={branch.condition} className="diagram-branch">
                    <span className="diagram-condition">If {branch.condition}</span>
                    <span className="diagram-outcome">
                      <span className="diagram-arrow" aria-hidden="true">
                        →
                      </span>
                      {branch.outcome}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
    </figure>
  );
}
