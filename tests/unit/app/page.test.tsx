// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.
//

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage, { metadata } from "@/app/page";
import { AGPL_LICENSE_NAME, PROJECT_REPOSITORY_URL } from "@/lib/licensing/agpl";

describe("HomePage", () => {
  it("provides clear page metadata", () => {
    expect(metadata.title).toBe("Mail-Chemistry");
  });

  it("identifies the product as the email troubleshooting game", () => {
    render(<HomePage />);

    expect(screen.getByText("Mail-Chemistry")).toBeInTheDocument();
    expect(screen.getByText("The email troubleshooting game")).toBeInTheDocument();
  });

  it("renders the simulation-first product introduction", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", { name: "Troubleshoot email delivery, one mission at a time." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("note", { name: "Simulation safety notice" })).toHaveTextContent(
      "No accounts, credentials, network calls, or real email delivery.",
    );
  });

  it("displays the Appropriate Legal Notices required by AGPL section 5(d)", () => {
    render(<HomePage />);

    const notice = screen.getByRole("region", { name: "Legal notice" });
    expect(notice).toHaveTextContent("Copyright (C) 2026 Mikaiah");
    expect(notice).toHaveTextContent("WITHOUT ANY WARRANTY");
    expect(notice).toHaveTextContent(AGPL_LICENSE_NAME);
  });

  it("offers the corresponding source required by AGPL section 13", () => {
    render(<HomePage />);

    const sourceLink = screen.getByRole("link", { name: "Source code" });
    expect(sourceLink).toHaveAttribute("href", PROJECT_REPOSITORY_URL);
  });
});
