// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

/**
 * The capabilities a simulated provider can declare.
 *
 * `idempotency` means the fictional provider honors an idempotency key, so repeating the same
 * request cannot create a second message.
 */
export const PROVIDER_CAPABILITIES = ["send", "delivery-status", "idempotency"] as const;

export type ProviderCapability = (typeof PROVIDER_CAPABILITIES)[number];

export interface SimulatedProviderDefinition {
  id: string;
  name: string;
  description: string;
  capabilities: readonly ProviderCapability[];
}
