// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//
export const PROJECT_COPYRIGHT = "Copyright (C) 2026 Mikaiah";

export const PROJECT_REPOSITORY_URL = "https://github.com/unmim/mail-chemistry";

export const AGPL_LICENSE_URL = "https://www.gnu.org/licenses/agpl-3.0.html";

export const AGPL_LICENSE_NAME = "GNU Affero General Public License v3.0";

export const AGPL_SPDX_IDENTIFIER = "AGPL-3.0-or-later";

export interface LegalNotice {
  copyright: string;
  licenseName: string;
  licenseUrl: string;
  sourceUrl: string;
  warranty: string;
  conveyance: string;
}

/**
 * AGPL section 5(d) requires an interactive user interface to display Appropriate Legal Notices.
 * Section 0 defines those as a prominently visible feature showing the copyright notice, the
 * absence of warranty, the right to convey the work under the License, and how to view the License.
 */
export function getLegalNotice(): LegalNotice {
  return {
    copyright: PROJECT_COPYRIGHT,
    licenseName: AGPL_LICENSE_NAME,
    licenseUrl: AGPL_LICENSE_URL,
    sourceUrl: PROJECT_REPOSITORY_URL,
    warranty:
      "This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; " +
      "without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.",
    conveyance:
      "You may convey this work and modified versions under the terms of the license above.",
  };
}
