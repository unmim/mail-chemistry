// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

"use client";

/**
 * The Understand panel: the ideas behind the simulation.
 *
 * The panel is reference material. Every concept is progressively disclosed, so a learner can read
 * the one idea they need without a wall of text, and nothing in the panel is required to run a
 * simulation or to finish a challenge.
 *
 * A link from the interface opens the concept it names. The panel owns the disclosures: it listens
 * for the location hash and for a click on one of its own links, so the link and the reference text
 * never drift apart.
 */

import { useEffect } from "react";
import { UNDERSTAND_CONCEPTS, type UnderstandConcept } from "@/features/playground/understand";
import { getDiagram } from "@/features/playground/diagrams";
import { Diagram } from "@/features/playground/Diagram";
import { getReference } from "@/features/playground/references";
import { GlossaryTerm } from "@/features/playground/GlossaryTerm";

/** The prefix of the element identifier that names a concept. */
const ID_PREFIX = "understand-";

/** The prefix of the location hash that names a concept. */
const HASH_PREFIX = `#${ID_PREFIX}`;

export function UnderstandPanel() {
  useEffect(() => {
    /**
     * Opens the concept with the given identifier.
     *
     * The function returns the opened element, or `undefined` when the identifier names no
     * concept. It never opens a different concept.
     */
    function openConcept(conceptId: string): HTMLDetailsElement | undefined {
      const target = document.getElementById(`${ID_PREFIX}${conceptId}`);
      if (target instanceof HTMLDetailsElement) {
        target.open = true;
        return target;
      }
      return undefined;
    }

    /**
     * Opens the concept the location hash names.
     *
     * A hash that names no concept leaves every disclosure as it is.
     */
    function openFromHash(): void {
      const conceptId = window.location.hash.replace(HASH_PREFIX, "");
      if (conceptId !== window.location.hash) {
        openConcept(conceptId);
      }
    }

    /**
     * Opens the concept a link points at and moves the focus to it.
     *
     * The panel listens on the document so that a link anywhere in the interface can open a
     * concept. The focus follows the link, so a keyboard or screen-reader user lands on the
     * explanation instead of on the link they left behind.
     */
    function openFromLink(event: Event): void {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      const link = target.closest("a.understand-link");
      if (!(link instanceof HTMLAnchorElement)) {
        return;
      }
      const href = link.getAttribute("href");
      if (!href?.startsWith(HASH_PREFIX)) {
        return;
      }
      const opened = openConcept(href.slice(HASH_PREFIX.length));
      opened?.focus();
    }

    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    document.addEventListener("click", openFromLink);
    return () => {
      window.removeEventListener("hashchange", openFromHash);
      document.removeEventListener("click", openFromLink);
    };
  }, []);

  return (
    <section className="panel understand-panel" aria-labelledby="understand-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Understand</p>
          <h2 id="understand-heading">The ideas behind the simulation</h2>
        </div>
        <span className="simulation-chip">Reference only</span>
      </div>
      <p className="panel-intro">
        Every concept below says what it means in real email delivery and what this playground
        models. Nothing here is required to finish a challenge, and nothing here changes a run.
      </p>

      <ul className="understand-list">
        {UNDERSTAND_CONCEPTS.map((concept) => (
          <li key={concept.id}>
            <details
              id={`${ID_PREFIX}${concept.id}`}
              className="understand-concept"
              role="group"
              aria-labelledby={`${ID_PREFIX}${concept.id}-title`}
              tabIndex={-1}
            >
              <summary id={`${ID_PREFIX}${concept.id}-title`}>{concept.title}</summary>
              <ConceptDetails concept={concept} />
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The body of one concept: its explanation, its diagram, its references, and its terms. */
function ConceptDetails({ concept }: { concept: UnderstandConcept }) {
  const diagram = concept.diagramId ? getDiagram(concept.diagramId) : undefined;
  const references = (concept.referenceIds ?? [])
    .map((referenceId) => getReference(referenceId))
    .filter((reference) => reference !== undefined);

  return (
    <div className="understand-body">
      <p>{concept.summary}</p>

      <h3>In real email delivery</h3>
      <p>{concept.inPractice}</p>

      <h3>In this playground</h3>
      <p>{concept.inThisPlayground}</p>

      <h3>For example</h3>
      <p>{concept.example}</p>

      {diagram ? <Diagram diagram={diagram} /> : null}

      {references.length > 0 ? (
        <div className="understand-references">
          <h3>References</h3>
          <p className="field-help">
            These sources describe real email delivery and general practice. They are not the rule
            the simulator applies.
          </p>
          <ul className="reference-list">
            {references.map((reference) => (
              <li key={reference.id} className="reference-item">
                <a href={reference.url} target="_blank" rel="noopener noreferrer">
                  {reference.title}
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </a>
                <span className="reference-publisher">{reference.publisher}</span>
                <span className="reference-supports">Supports {reference.supports}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {concept.relatedTerms.length > 0 ? (
        <p className="understand-terms">
          Related terms:{" "}
          {concept.relatedTerms.map((termId, index) => (
            <span key={termId}>
              {index > 0 ? ", " : ""}
              <GlossaryTerm entryId={termId} />
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}
