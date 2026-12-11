#!/usr/bin/env node
// Regenerates eslint-suppressions.json by dropping suppressions that no longer match any error.
// Run it from any folder of the checkout after merging a branch (the gate calls it too). It never
// adds suppressions; it prints whether the file changed and exits with ESLint's status.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SUPPRESSIONS = join(ROOT, "eslint-suppressions.json");
const ESLINT = join(ROOT, "node_modules", "eslint", "bin", "eslint.js");

function read() {
  return existsSync(SUPPRESSIONS) ? readFileSync(SUPPRESSIONS, "utf8") : "";
}

if (!existsSync(ESLINT)) {
  process.stderr.write(
    "prune-suppressions: eslint is not installed; run npm ci at the repo root\n",
  );
  process.exit(1);
}

const before = read();
const result = spawnSync(
  process.execPath,
  [ESLINT, "web", "packages", "mobile", "--prune-suppressions"],
  {
    cwd: ROOT,
    stdio: "inherit",
  },
);
const changed = read() !== before;
process.stdout.write(
  changed
    ? "prune-suppressions: eslint-suppressions.json changed; commit it\n"
    : "prune-suppressions: eslint-suppressions.json unchanged\n",
);
process.exit(result.status ?? 1);
