// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The beginner starting points of the Free Lab.
 *
 * Each preset is one click away and states the idea it teaches, so a first-time user can run a
 * meaningful simulation without reading the documentation first.
 */

import { BEGINNER_PRESETS } from "@/lib/simulation/presets";

interface BeginnerPresetsProps {
  activePresetId: string | null;
  onApplyPreset: (presetId: string) => void;
}

export function BeginnerPresets({ activePresetId, onApplyPreset }: BeginnerPresetsProps) {
  return (
    <fieldset className="policy-fieldset preset-fieldset">
      <legend>Beginner starting points</legend>
      <p className="field-help">
        Each starting point sets up a complete simulated run and explains the one idea it teaches.
        Picking one replaces the current route, scenario, and settings.
      </p>
      <ul className="preset-list">
        {BEGINNER_PRESETS.map((preset) => {
          const isActive = preset.id === activePresetId;
          return (
            <li key={preset.id} className={`preset-card${isActive ? " preset-active" : ""}`}>
              <h3>{preset.name}</h3>
              <p className="preset-lesson">{preset.lesson}</p>
              <p className="preset-look-for">{preset.lookFor}</p>
              <button
                type="button"
                className={isActive ? "secondary-button" : "primary-button"}
                onClick={() => onApplyPreset(preset.id)}
                aria-label={`Load the starting point: ${preset.name}`}
              >
                {isActive ? "Loaded" : "Load this starting point"}
              </button>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
