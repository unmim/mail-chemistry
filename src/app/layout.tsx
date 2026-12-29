// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mail-Chemistry — the email troubleshooting game",
  description:
    "A free, open-source, browser-based game for learning email delivery reliability through simulated troubleshooting missions. Nothing is sent to a real provider.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
