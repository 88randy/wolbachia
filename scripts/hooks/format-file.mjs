#!/usr/bin/env node
// Claude Code PostToolUse hook (Edit|Write|MultiEdit): formats the file the tool just touched.
// Reads the hook JSON from stdin and uses tool_input.file_path. It never blocks the edit: on any
// problem it prints one warning line to stderr and exits 0. See scripts/hooks/README.md.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";

const RUFF = "ruff@0.17.3";
const PRETTIER_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
  ".md",
  ".css",
]);
const LF_EXTENSIONS = new Set([
  ...PRETTIER_EXTENSIONS,
  ".py",
  ".pyi",
  ".html",
  ".yaml",
  ".yml",
  ".toml",
  ".txt",
  ".sh",
  ".sql",
]);
// Paths (relative to the repository root, `/` separators) that are generated or external.
const SKIPPED = [
  /(^|\/)node_modules\//,
  /^packages\/api-client\/src\/generated\//,
  /^packages\/api-client\/openapi\.yaml$/,
  /^design\//,
  /^\.claude\/worktrees\//,
];
const TOOL_TIMEOUT_MS = 60_000;

function warn(message) {
  process.stderr.write(`format-file hook: ${message}\n`);
}

function readStdin() {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

/** The checkout (main or worktree) that owns the file: the nearest folder with a `.git` entry. */
function findRepoRoot(file) {
  let dir = dirname(file);
  for (;;) {
    if (existsSync(join(dir, ".git"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    timeout: TOOL_TIMEOUT_MS,
    windowsHide: true,
    shell: false,
  });
  if (result.error) throw new Error(`${command}: ${result.error.message}`);
  if (result.status !== 0) {
    const detail = `${result.stderr || result.stdout}`.trim().split(/\r?\n/)[0] ?? "";
    throw new Error(`${command} ${args[0] ?? ""} exited ${result.status}: ${detail}`);
  }
}

function normalizeLineEndings(file) {
  const text = readFileSync(file, "utf8");
  if (text.includes("\r\n")) writeFileSync(file, text.replaceAll("\r\n", "\n"), "utf8");
}

/** Prettier from the file's own checkout, else from the session's project (a worktree may lack node_modules). */
function findPrettier(root) {
  const candidates = [root, process.env.CLAUDE_PROJECT_DIR].filter(Boolean);
  for (const dir of candidates) {
    const bin = join(dir, "node_modules", "prettier", "bin", "prettier.cjs");
    if (existsSync(bin)) return bin;
  }
  return undefined;
}

function formatPython(file, root) {
  const config = join(root, "backend", "pyproject.toml");
  // Ruff's documented order: sort imports, then format. Only the isort rule is fixed here, so an
  // import the agent has not used yet is never removed between two edits.
  run(
    "uvx",
    [RUFF, "check", "--config", config, "--select", "I", "--fix", "--exit-zero", "--quiet", file],
    root,
  );
  run("uvx", [RUFF, "format", "--config", config, "--quiet", file], root);
}

function formatWithPrettier(file, root) {
  const prettier = findPrettier(root);
  if (!prettier) {
    warn(`prettier not installed (run npm ci); ${relative(root, file)} left unformatted`);
    return;
  }
  // cwd = repository root, so .prettierignore (e.g. *.md, backend/) and .prettierrc.json apply.
  run(
    process.execPath,
    [prettier, "--write", "--ignore-unknown", "--log-level", "warn", file],
    root,
  );
}

/** The absolute path of the edited file from the hook JSON, or undefined when there is none. */
function editedFile(raw) {
  if (!raw.trim()) return undefined;
  // A BOM appears when the JSON is piped by hand from Windows PowerShell.
  const input = JSON.parse(raw.replace(/^\uFEFF/, ""));
  const filePath = input?.tool_input?.file_path;
  if (typeof filePath !== "string" || filePath === "") return undefined;
  const file = resolve(input.cwd ?? process.cwd(), filePath);
  return existsSync(file) && statSync(file).isFile() ? file : undefined;
}

/** The file's checkout and its path there, unless the file is outside it or generated. */
function formattableLocation(file) {
  const root = findRepoRoot(file);
  if (!root) return undefined;
  const rel = relative(root, file).split(sep).join("/");
  if (rel.startsWith("..") || SKIPPED.some((pattern) => pattern.test(rel))) return undefined;
  return { root, rel };
}

function main() {
  const file = editedFile(readStdin());
  if (!file) return;
  const location = formattableLocation(file);
  if (!location) return;
  const { root, rel } = location;
  const ext = extname(file).toLowerCase();
  if (!LF_EXTENSIONS.has(ext)) return;
  // Before the formatters: ruff keeps the line ending it detects, so CRLF would survive it.
  normalizeLineEndings(file);

  if ((ext === ".py" || ext === ".pyi") && rel.startsWith("backend/")) formatPython(file, root);
  else if (PRETTIER_EXTENSIONS.has(ext)) formatWithPrettier(file, root);
}

try {
  main();
} catch (error) {
  warn(error instanceof Error ? error.message : String(error));
}
process.exit(0);
