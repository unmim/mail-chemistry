// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Mikaiah
//
// This program is free software: you can redistribute it and/or modify it under
// the terms of the GNU Affero General Public License version 3. See LICENSE.

/**
 * Verifies that every source file carries the AGPL section 5(a)-(b) notice.
 *
 * AGPL section 5(a) requires modified versions to carry prominent notices stating that they are
 * released under this License. This check keeps that obligation mechanically enforced instead of
 * relying on reviewer diligence.
 */

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const REQUIRED_SPDX = "SPDX-License-Identifier: AGPL-3.0-or-later";
const REQUIRED_COPYRIGHT = "Copyright (C) 2026 Mikaiah";

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".css"]);
const SCAN_DIRECTORIES = ["src", "tests"];
const IGNORED_DIRECTORIES = new Set(["node_modules", ".next", ".vinext", "dist", "coverage"]);

async function collectSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (IGNORED_DIRECTORIES.has(entry.name)) {
        continue;
      }
      files.push(...(await collectSourceFiles(entryPath)));
      continue;
    }

    if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      files.push(entryPath);
    }
  }

  return files;
}

async function main() {
  const root = process.cwd();
  const files = [];

  for (const directory of SCAN_DIRECTORIES) {
    files.push(...(await collectSourceFiles(path.join(root, directory))));
  }

  const violations = [];

  for (const file of files) {
    const contents = await readFile(file, "utf8");
    const header = contents.slice(0, 400);
    const relativePath = path.relative(root, file);

    if (!header.includes(REQUIRED_SPDX) || !header.includes(REQUIRED_COPYRIGHT)) {
      violations.push(relativePath);
    }
  }

  if (violations.length > 0) {
    console.error("Missing or incorrect AGPL source-file notice in:");
    for (const file of violations) {
      console.error(`  - ${file}`);
    }
    console.error(
      `\nAdd this header to each listed file:\n${REQUIRED_SPDX}\n${REQUIRED_COPYRIGHT}`,
    );
    process.exitCode = 1;
    return;
  }

  console.log(`AGPL notice present in all ${files.length} source files.`);
}

await main();
