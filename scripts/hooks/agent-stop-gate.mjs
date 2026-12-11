#!/usr/bin/env node
// Claude Code Stop / SubagentStop hook (issue 466): an agent cannot finish its task in an agent
// worktree while its branch lacks the current origin/develop or the staged gate (#464) is red.
// Exit 0 lets the agent stop (stdout: one JSON object with a systemMessage); exit 2 blocks it and
// Claude receives stderr as the reason. See scripts/hooks/README.md.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const MAX_CONSECUTIVE_BLOCKS = 3;
const DEVELOP = "origin/develop";
const GIT_TIMEOUT_MS = 60_000;
// Below the 1200 s hook timeout in .claude/settings.json, so the hook reports instead of being killed.
const GATE_TIMEOUT_MS = 1_140_000;
const TAIL_LINES = 40;

// ---------------------------------------------------------------- pure decision logic (tested)

/** Forward slashes, no trailing slash: comparable on Windows and POSIX. */
export function normalizePath(path) {
  return String(path ?? "")
    .replaceAll("\\", "/")
    .replace(/\/+$/, "");
}

/** True for `<repo>/.claude/worktrees/agent-*` (or a folder inside it), never the main checkout or develop-int. */
export function isAgentWorktree(path) {
  return /\/\.claude\/worktrees\/agent-[^/]+(\/|$)/i.test(normalizePath(path));
}

/**
 * Folders that may be the agent's worktree, in order. A Stop hook in a session started inside the
 * worktree gets it as `cwd`. A SubagentStop hook runs in the parent session, whose `cwd` may be the
 * main checkout; Claude Code names isolated worktrees `agent-<agent_id>` (observed, not documented),
 * so that folder is tried next. The caller keeps the first one that exists and is an agent worktree.
 */
export function candidateWorktrees(input, mainCheckout) {
  const candidates = [];
  if (input?.cwd) candidates.push(normalizePath(input.cwd));
  const agentId = typeof input?.agent_id === "string" ? input.agent_id : "";
  if (agentId && /^[\w-]+$/.test(agentId) && mainCheckout) {
    candidates.push(`${normalizePath(mainCheckout)}/.claude/worktrees/agent-${agentId}`);
  }
  return candidates.filter(isAgentWorktree);
}

/** Key of the loop counter: one per session and subagent. */
export function sessionKey(input) {
  return `${input?.session_id ?? "unknown"}:${input?.agent_id ?? "main"}`;
}

/**
 * Blocks already issued in a row for this stop. `stop_hook_active` is false on a stop that no stop
 * hook caused, so the sequence starts again from zero there.
 */
export function previousBlocks(state, key, stopHookActive) {
  if (!stopHookActive) return 0;
  const count = state?.blocks?.[key];
  return Number.isInteger(count) && count > 0 ? count : 0;
}

/** `give-up` once the hook has blocked MAX_CONSECUTIVE_BLOCKS times in a row, else `check`. */
export function loopDecision(blocksSoFar) {
  return blocksSoFar >= MAX_CONSECUTIVE_BLOCKS ? "give-up" : "check";
}

/**
 * What to do with the branch: `nothing` (no commits ahead of develop, clean tree), `merge-develop`
 * (develop has commits the branch lacks) or `run-gate`.
 */
export function branchDecision({ ahead, behind, dirty }) {
  if (ahead === 0 && !dirty) return "nothing";
  if (behind > 0) return "merge-develop";
  return "run-gate";
}

/** Same commit, same develop and a clean tree as the last green run: no need to run the gate again. */
export function isCachedGreen(lastGreen, { head, develop, dirty }) {
  return !dirty && lastGreen?.head === head && lastGreen?.develop === develop;
}

/** The gate's verdict from its output: last `GATE_GREEN` / `GATE_FAILED <stage> <check>` line. */
export function parseGateOutput(output, exitCode) {
  const lines = String(output ?? "").split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i].trim();
    if (line.startsWith("GATE_GREEN") && exitCode === 0) return { status: "green" };
    const failed = /^GATE_FAILED\s+(\S+)(?:\s+(\S+))?/.exec(line);
    if (failed) return { status: "failed", stage: failed[1], check: failed[2] ?? "" };
  }
  return { status: exitCode === 0 ? "green" : "unknown" };
}

export function tail(text, count = TAIL_LINES) {
  const lines = String(text ?? "")
    .replace(/\s+$/, "")
    .split(/\r?\n/);
  return lines.slice(-count).join("\n");
}

// ---------------------------------------------------------------- side effects

function git(args, cwd, timeout = GIT_TIMEOUT_MS) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    timeout,
    windowsHide: true,
  });
  return {
    ok: !result.error && result.status === 0,
    out: (result.stdout ?? "").trim(),
    err: (result.stderr ?? result.error?.message ?? "").trim(),
  };
}

function readStdin() {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

function readState(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return {};
  }
}

function writeState(file, state) {
  try {
    writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  } catch {
    // The state only guards against loops; failing to write it must not block the agent.
  }
}

/** Let the agent stop; the message is shown to the user (documented `systemMessage`). */
function allow(message) {
  if (message)
    process.stdout.write(`${JSON.stringify({ systemMessage: `agent-stop-gate: ${message}` })}\n`);
  process.exit(0);
}

/**
 * Block the stop. stderr goes to Claude as the reason. stdout is not blank on purpose: Claude Code
 * treats an exit 2 with blank stdout and "No such file" in stderr as a misplaced script, and gate
 * output can contain those words.
 */
function block(state, stateFile, key, blocksSoFar, reason) {
  state.blocks = { ...state.blocks, [key]: blocksSoFar + 1 };
  writeState(stateFile, state);
  process.stdout.write(`agent-stop-gate: blocked (${blocksSoFar + 1}/${MAX_CONSECUTIVE_BLOCKS})\n`);
  process.stderr.write(
    `agent-stop-gate (#466), block ${blocksSoFar + 1} of ${MAX_CONSECUTIVE_BLOCKS}: ${reason}\n` +
      "Fix it, rerun only the failing check, then stop again (the hook reruns the gate). " +
      "If you cannot fix it, explain the blocker in your report.\n",
  );
  process.exit(2);
}

function findWorktree(input) {
  const cwd = input.cwd ? resolve(input.cwd) : process.cwd();
  // The main checkout: the parent of the common git dir (`<main>/.git`).
  const common = git(["rev-parse", "--path-format=absolute", "--git-common-dir"], cwd);
  const mainCheckout = common.ok ? normalizePath(common.out).replace(/\/\.git$/, "") : undefined;
  for (const candidate of candidateWorktrees({ ...input, cwd }, mainCheckout)) {
    const top = git(["rev-parse", "--show-toplevel"], candidate);
    if (top.ok && isAgentWorktree(top.out)) return normalizePath(top.out);
  }
  return undefined;
}

function runGate(worktree) {
  const windows = process.platform === "win32";
  const script = join(worktree, "scripts", "gate", windows ? "gate.ps1" : "gate.sh");
  const [command, args] = windows
    ? ["powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script]]
    : ["bash", [script]];
  const started = Date.now();
  const result = spawnSync(command, args, {
    cwd: worktree,
    encoding: "utf8",
    timeout: GATE_TIMEOUT_MS,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  return {
    output,
    exitCode: result.error ? -1 : result.status,
    error: result.error?.message,
    seconds: Math.round((Date.now() - started) / 1000),
  };
}

function main() {
  if ((process.env.AGENT_STOP_GATE ?? "").toLowerCase() === "off") return allow();
  let input;
  try {
    input = JSON.parse(readStdin().replace(/^﻿/, "") || "{}");
  } catch {
    return allow("hook input is not JSON; gate skipped");
  }

  const worktree = findWorktree(input);
  if (!worktree) return allow(); // main checkout, develop-int or anything else: never gated.

  const stateFile = resolve(
    worktree,
    git(["rev-parse", "--git-path", "agent-stop-gate.json"], worktree).out ||
      ".git/agent-stop-gate.json",
  );
  const state = readState(stateFile);
  const key = sessionKey(input);
  const blocksSoFar = previousBlocks(state, key, input.stop_hook_active === true);
  const resetAndAllow = (message) => {
    if (state.blocks) delete state.blocks[key];
    writeState(stateFile, state);
    return allow(message);
  };

  if (loopDecision(blocksSoFar) === "give-up") {
    return resetAndAllow(
      `gate still red after ${MAX_CONSECUTIVE_BLOCKS} attempts in ${worktree}; report the blocker (last log: ${stateFile.replace(/\.json$/, ".log")})`,
    );
  }

  const fetch = git(["fetch", "--quiet", "origin", "develop"], worktree);
  const develop = git(["rev-parse", DEVELOP], worktree);
  if (!develop.ok)
    return resetAndAllow(`no ${DEVELOP} in ${worktree}; gate skipped (run git fetch origin)`);
  const head = git(["rev-parse", "HEAD"], worktree).out;
  const ahead = Number(git(["rev-list", "--count", `${DEVELOP}..HEAD`], worktree).out || 0);
  const behind = Number(git(["rev-list", "--count", `HEAD..${DEVELOP}`], worktree).out || 0);
  const dirty = git(["status", "--porcelain"], worktree).out !== "";
  const facts = { head, develop: develop.out, dirty };
  const fetchNote = fetch.ok ? "" : ` (git fetch failed, using the local ${DEVELOP})`;

  const decision = branchDecision({ ahead, behind, dirty });
  if (decision === "nothing") return resetAndAllow();
  if (decision === "merge-develop") {
    return block(
      state,
      stateFile,
      key,
      blocksSoFar,
      `merge origin/develop first: the branch lacks ${behind} commit(s) of ${DEVELOP} ${develop.out.slice(0, 8)}${fetchNote}. ` +
        "Commit your work, run `git merge origin/develop` (never rebase), resolve conflicts (`npm run docs:index` for generated docs, renumber a clashing migration).",
    );
  }
  if (isCachedGreen(state.lastGreen, facts)) {
    return resetAndAllow(`pre-gate green on ${develop.out} (cached for ${head.slice(0, 8)})`);
  }

  const gateScript = join(worktree, "scripts", "gate", "gate.sh");
  if (!existsSync(gateScript))
    return resetAndAllow(
      `scripts/gate/gate.sh missing in ${worktree}; gate skipped (merge origin/develop)`,
    );
  if (!existsSync(join(worktree, "node_modules"))) {
    return resetAndAllow(
      `node_modules missing in ${worktree}; gate skipped. Run \`npm ci --no-audit --no-fund\` there, then the pre-gate`,
    );
  }

  const run = runGate(worktree);
  try {
    writeFileSync(stateFile.replace(/\.json$/, ".log"), run.output, "utf8");
  } catch {
    // The log is a convenience; the tail below is what the agent sees.
  }
  const verdict = parseGateOutput(run.output, run.exitCode);
  if (verdict.status === "green") {
    state.lastGreen = { ...facts, at: new Date().toISOString(), seconds: run.seconds };
    return resetAndAllow(`pre-gate green on ${develop.out} (${run.seconds}s)`);
  }
  const what =
    verdict.status === "failed"
      ? `gate failed at ${verdict.stage} ${verdict.check}`
      : `gate did not finish (exit ${run.exitCode}${run.error ? `, ${run.error}` : ""})`;
  return block(
    state,
    stateFile,
    key,
    blocksSoFar,
    `${what} after ${run.seconds}s in ${worktree}. Last lines:\n${tail(run.output)}\n`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    // Never trap the agent on a bug in the hook itself.
    allow(`hook error: ${error instanceof Error ? error.message : String(error)}`);
  }
}
