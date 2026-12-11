// Static Django migration graph check for the gate (issue 464). No database, no Django import.
//
// For every `backend/**/migrations/` folder (app label = folder name, as in this repo):
// - exactly one leaf node (a migration no other migration of the same app depends on);
// - no two migration files share a number prefix (`0019_a.py` and `0019_b.py`);
// - every same-app dependency points at an existing migration file.
// Two leaves or a duplicate prefix is what two branches adding a migration in parallel produce:
// Django would refuse to migrate until a merge migration exists.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BACKEND = join(ROOT, "backend");
const SKIP_DIRS = new Set([".venv", "node_modules", "__pycache__", ".git"]);

function findMigrationDirs(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.name === "migrations") found.push(full);
    else found.push(...findMigrationDirs(full));
  }
  return found;
}

// `dependencies = [("app", "0001_initial"), migrations.swappable_dependency(...)]`
// on one line or many: the list ends at its matching bracket.
function parseDependencies(source) {
  const start = /^\s*dependencies\s*=\s*\[/m.exec(source);
  if (!start) return [];
  let depth = 1;
  let end = start.index + start[0].length;
  for (; end < source.length && depth > 0; end += 1) {
    if (source[end] === "[") depth += 1;
    else if (source[end] === "]") depth -= 1;
  }
  const block = source.slice(start.index + start[0].length, end - 1);
  const pairs = [];
  const tuple = /\(\s*["']([\w.]+)["']\s*,\s*["']([\w]+)["']\s*,?\s*\)/g;
  for (let match = tuple.exec(block); match; match = tuple.exec(block)) {
    pairs.push([match[1], match[2]]);
  }
  return pairs;
}

function checkApp(dir) {
  const label = basename(dirname(dir));
  const names = readdirSync(dir)
    .filter((file) => /^\d{4}_\w+\.py$/.test(file))
    .map((file) => file.slice(0, -3));
  const problems = [];
  if (names.length === 0) return problems;
  const where = relative(ROOT, dir).replaceAll("\\", "/");

  const byPrefix = new Map();
  for (const name of names) {
    const prefix = name.slice(0, 4);
    byPrefix.set(prefix, [...(byPrefix.get(prefix) ?? []), name]);
  }
  for (const [prefix, group] of byPrefix) {
    if (group.length > 1) {
      problems.push(`${where}: duplicate number ${prefix}: ${group.join(", ")}`);
    }
  }

  const known = new Set(names);
  const referenced = new Set();
  for (const name of names) {
    const source = readFileSync(join(dir, `${name}.py`), "utf8");
    for (const [app, target] of parseDependencies(source)) {
      if (app !== label) continue;
      if (!known.has(target)) problems.push(`${where}/${name}.py: depends on missing ${target}`);
      referenced.add(target);
    }
  }
  const leaves = names.filter((name) => !referenced.has(name)).sort();
  if (leaves.length !== 1) {
    problems.push(
      `${where}: ${leaves.length} leaf migrations (${leaves.join(", ")}); expected exactly one` +
        " (add a merge migration or renumber)",
    );
  }
  return problems;
}

if (!existsSync(BACKEND)) {
  console.log("No backend/ folder: nothing to check.");
  process.exit(0);
}
const dirs = findMigrationDirs(BACKEND);
const problems = dirs.flatMap(checkApp);
if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  process.exit(1);
}
console.log(`migrations ok: ${dirs.length} apps, one leaf each, no duplicate numbers`);
