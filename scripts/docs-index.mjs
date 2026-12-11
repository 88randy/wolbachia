// Builds docs/decisions.md, docs/glossary.md and docs/web-screens.md from one file per entry
// (issue 463). Append-only shared tables conflicted on almost every branch merge and parallel
// branches took the same "next free" id; one file per entry never conflicts.
//
//   npm run docs:index          regenerate the three files
//   npm run docs:index:check    exit 1 if a file is stale or a fragment is invalid
//
// Each index folder (docs/decisions/, docs/glossary/, docs/web-screens/) holds:
//   _layout.md   hand-written text around the tables; a line `<!-- docs-index:rows -->`
//                (or `<!-- docs-index:rows <table> -->` in the glossary) marks where rows go
//   *.md         one entry each: front matter (`key: value`, JSON for quoted strings, numbers
//                and lists) plus a body that becomes the last column of the row
// Errors are printed as `docs_index.<code>: <detail>`. No dependencies: Node built-ins only.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const ROOT = new URL("..", import.meta.url);
const PLACEHOLDER = /^<!-- docs-index:rows(?: ([a-z0-9-]+))? -->$/;
const DEFAULT_TABLE = "";

class IndexError extends Error {
  constructor(code, detail) {
    super(`docs_index.${code}: ${detail}`);
  }
}

// Leading number first, then the rest as text: 9 < 10 < 462-s3 < 463, W9 < W10.
function naturalKey(id) {
  const match = /^[A-Za-z]*(\d+)(.*)$/.exec(id);
  return match ? [Number(match[1]), match[2]] : [Number.MAX_SAFE_INTEGER, id];
}

function compareNatural(left, right) {
  const [leftNumber, leftRest] = naturalKey(left);
  const [rightNumber, rightRest] = naturalKey(right);
  if (leftNumber !== rightNumber) return leftNumber - rightNumber;
  return compareText(leftRest, rightRest);
}

function compareText(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

const INDEXES = [
  {
    folder: "decisions",
    output: "docs/decisions.md",
    // `| # | Decision | Status | Owner |`
    entryId: (fields) => String(fields.id),
    // Existing ADRs keep their numbers; new ones use the issue number (`463`, `462-s3`).
    validId: (id) => /^\d+(-[a-z0-9]+)*$/.test(id),
    fileNameMatches: (fileName, id) => fileName === `${id}.md` || fileName.startsWith(`${id}-`),
    required: ["id", "status", "owner"],
    table: () => DEFAULT_TABLE,
    compare: (left, right) => compareNatural(left.id, right.id),
    cells: (fields, body) => [String(fields.id), body, fields.status, fields.owner],
  },
  {
    folder: "glossary",
    output: "docs/glossary.md",
    // `| Spanish | English name in code | [API / field form |] Notes |`; `api` adds the column.
    // One English name per table: the id is the table plus the code name.
    entryId: (fields) => `${fields.table}/${fields.code_name}`,
    validId: (id) => /^[a-z0-9-]+\/\S/.test(id),
    fileNameMatches: () => true,
    required: ["table", "order", "term", "code_name"],
    table: (fields) => fields.table,
    compare: (left, right) =>
      left.fields.order - right.fields.order || compareText(left.fields.term, right.fields.term),
    cells: (fields, body) =>
      fields.api === undefined
        ? [fields.term, fields.code_name, body]
        : [fields.term, fields.code_name, fields.api, body],
  },
  {
    folder: "web-screens",
    output: "docs/web-screens.md",
    // `| Code | Screen | Profiles | Designed states / variants | Journey |`
    entryId: (fields) => fields.code,
    // Screen codes are reserved in the issue before work starts.
    validId: (id) => /^W\d+[a-z0-9-]*$/.test(id),
    fileNameMatches: (fileName, id) => fileName === `${id}.md`,
    required: ["code", "title", "profiles", "journey"],
    table: () => DEFAULT_TABLE,
    compare: (left, right) => compareNatural(left.id, right.id),
    cells: (fields, body) => [fields.code, fields.title, fields.profiles, body, fields.journey],
  },
];

function readText(relativePath) {
  return readFileSync(new URL(relativePath, ROOT), "utf8").replace(/\r\n?/g, "\n");
}

function parseValue(raw, path, key) {
  if (raw.startsWith('"') || raw.startsWith("[")) {
    try {
      return JSON.parse(raw);
    } catch {
      throw new IndexError("bad_front_matter", `${path}: "${key}" is not valid JSON (${raw})`);
    }
  }
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

function parseFragment(path) {
  const text = readText(path);
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!match) throw new IndexError("bad_front_matter", `${path}: missing --- front matter ---`);
  const fields = {};
  for (const line of match[1].split("\n")) {
    if (line.trim() === "") continue;
    const separator = line.indexOf(":");
    if (separator <= 0) throw new IndexError("bad_front_matter", `${path}: cannot read "${line}"`);
    const key = line.slice(0, separator).trim();
    if (key in fields) throw new IndexError("bad_front_matter", `${path}: "${key}" appears twice`);
    fields[key] = parseValue(line.slice(separator + 1).trim(), path, key);
  }
  // A table cell is one line: wrapped body lines are joined with a space.
  const body = match[2]
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");
  return { fields, body };
}

// A bare | splits a table cell, even inside a `code span`, so it is escaped; GitHub renders
// \| as | in both places. An already escaped \| is kept as written.
function cellText(value) {
  const text = Array.isArray(value) ? value.join(", ") : String(value ?? "");
  return text.trim().replace(/(?<!\\)\|/g, "\\|");
}

function renderRow(cells) {
  return `|${cells.map((cell) => (cell === "" ? " " : ` ${cell} `)).join("|")}|`;
}

function readEntry(index, dir, fileName) {
  const path = `${dir}/${fileName}`;
  const { fields, body } = parseFragment(path);
  // A required key must be present. Only a few migrated rows that never had a status or
  // owner keep an empty string; ids are checked below.
  const missing = index.required.find((field) => !(field in fields));
  if (missing) throw new IndexError("missing_field", `${path}: front matter needs "${missing}"`);
  if (index.folder === "glossary" && typeof fields.order !== "number") {
    throw new IndexError("bad_front_matter", `${path}: "order" must be a number`);
  }
  const id = index.entryId(fields);
  if (!index.validId(id)) throw new IndexError("bad_id", `${path}: "${id}" is not a valid id`);
  if (!index.fileNameMatches(fileName, id)) {
    throw new IndexError("id_filename_mismatch", `${path}: file name must start with its id`);
  }
  return { id, path, fields, body, table: index.table(fields) };
}

function loadEntries(index) {
  const dir = `docs/${index.folder}`;
  const fileNames = readdirSync(new URL(dir, ROOT))
    .filter((name) => name.endsWith(".md") && !name.startsWith("_") && name !== "README.md")
    .sort(compareText);
  const seen = new Map();
  return fileNames.map((fileName) => {
    const entry = readEntry(index, dir, fileName);
    if (seen.has(entry.id)) {
      throw new IndexError(
        "duplicate_id",
        `"${entry.id}" is used by ${seen.get(entry.id)} and ${entry.path}`,
      );
    }
    seen.set(entry.id, entry.path);
    return entry;
  });
}

function groupByTable(entries) {
  const byTable = new Map();
  for (const entry of entries) {
    if (!byTable.has(entry.table)) byTable.set(entry.table, []);
    byTable.get(entry.table).push(entry);
  }
  return byTable;
}

// Replaces every placeholder line of the layout with its sorted rows.
function fillLayout(index, layoutPath, byTable) {
  const usedTables = new Set();
  const lines = readText(layoutPath)
    .split("\n")
    .flatMap((line) => {
      const placeholder = PLACEHOLDER.exec(line);
      if (!placeholder) return [line];
      const table = placeholder[1] ?? DEFAULT_TABLE;
      if (usedTables.has(table)) {
        throw new IndexError("bad_layout", `${layoutPath}: table "${table}" is placed twice`);
      }
      usedTables.add(table);
      return (byTable.get(table) ?? [])
        .sort(index.compare)
        .map((entry) => renderRow(index.cells(entry.fields, entry.body).map(cellText)));
    });
  const orphan = [...byTable.keys()].find((table) => !usedTables.has(table));
  if (orphan !== undefined) {
    const path = byTable.get(orphan)[0].path;
    const detail = `no "<!-- docs-index:rows ${orphan} -->" line in ${layoutPath}`;
    throw new IndexError("unknown_table", `${path}: ${detail}`);
  }
  return lines;
}

function buildIndex(index) {
  const layoutPath = `docs/${index.folder}/_layout.md`;
  if (!existsSync(new URL(layoutPath, ROOT))) {
    throw new IndexError("missing_layout", `${layoutPath} does not exist`);
  }
  const lines = fillLayout(index, layoutPath, groupByTable(loadEntries(index)));
  const header =
    `<!-- Generated by scripts/docs-index.mjs — do not edit; ` +
    `add a file under docs/${index.folder}/ and run npm run docs:index -->`;
  return `${header}\n${lines.join("\n")}`;
}

function main() {
  const check = process.argv.includes("--check");
  const stale = [];
  for (const index of INDEXES) {
    const generated = buildIndex(index);
    const outputUrl = new URL(index.output, ROOT);
    const current = existsSync(outputUrl) ? readText(index.output) : null;
    if (current === generated) continue;
    if (check) {
      stale.push(index.output);
    } else {
      writeFileSync(outputUrl, generated, "utf8");
      console.log(`docs-index: wrote ${index.output}`);
    }
  }
  if (stale.length > 0) {
    for (const output of stale) {
      console.error(`docs_index.stale: ${output} is out of date. Run: npm run docs:index`);
    }
    process.exit(1);
  }
  if (check) console.log("docs-index: decisions, glossary and web-screens are up to date");
}

try {
  main();
} catch (error) {
  if (!(error instanceof IndexError)) throw error;
  console.error(error.message);
  process.exit(1);
}
