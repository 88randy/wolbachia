// node --test scripts/hooks/test  (issue 466: decision logic of the agent Stop hook)
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  MAX_CONSECUTIVE_BLOCKS,
  branchDecision,
  candidateWorktrees,
  isAgentWorktree,
  isCachedGreen,
  loopDecision,
  parseGateOutput,
  previousBlocks,
  sessionKey,
} from "../agent-stop-gate.mjs";

const MAIN = "C:/repo/wolbachia";

test("only agent worktrees are gated", () => {
  assert.equal(isAgentWorktree(`${MAIN}/.claude/worktrees/agent-ab01`), true);
  assert.equal(
    isAgentWorktree("C:\\repo\\wolbachia\\.claude\\worktrees\\agent-ab01\\web\\src"),
    true,
  );
  assert.equal(isAgentWorktree("/home/u/repo/.claude/worktrees/agent-x/"), true);
  assert.equal(isAgentWorktree(MAIN), false);
  assert.equal(isAgentWorktree(`${MAIN}/.claude/worktrees/develop-int`), false);
  assert.equal(isAgentWorktree(`${MAIN}/.claude/worktrees/my-agent-x`), false);
  assert.equal(isAgentWorktree(""), false);
});

test("a SubagentStop from the main checkout finds the worktree named after agent_id", () => {
  const input = { cwd: MAIN, agent_id: "ab01", hook_event_name: "SubagentStop" };
  assert.deepEqual(candidateWorktrees(input, MAIN), [`${MAIN}/.claude/worktrees/agent-ab01`]);
  // cwd already inside the worktree comes first.
  const inside = { cwd: `${MAIN}/.claude/worktrees/agent-ab01`, agent_id: "ab01" };
  assert.equal(candidateWorktrees(inside, MAIN)[0], `${MAIN}/.claude/worktrees/agent-ab01`);
  // The orchestrator's own Stop: nothing to gate. A path-like agent_id is ignored.
  assert.deepEqual(candidateWorktrees({ cwd: MAIN }, MAIN), []);
  assert.deepEqual(candidateWorktrees({ cwd: MAIN, agent_id: "../x" }, MAIN), []);
});

test("loop counter: blocks count only while stop_hook_active, give up after the maximum", () => {
  const key = sessionKey({ session_id: "s1", agent_id: "a1" });
  assert.equal(key, "s1:a1");
  assert.equal(sessionKey({ session_id: "s1" }), "s1:main");
  const state = { blocks: { [key]: 2 } };
  assert.equal(previousBlocks(state, key, true), 2);
  assert.equal(previousBlocks(state, key, false), 0, "a fresh stop starts a new sequence");
  assert.equal(previousBlocks({}, key, true), 0);
  assert.equal(loopDecision(MAX_CONSECUTIVE_BLOCKS - 1), "check");
  assert.equal(loopDecision(MAX_CONSECUTIVE_BLOCKS), "give-up");
  assert.equal(MAX_CONSECUTIVE_BLOCKS, 3);
});

test("branch decision: nothing to check, merge develop first, or run the gate", () => {
  assert.equal(branchDecision({ ahead: 0, behind: 5, dirty: false }), "nothing");
  assert.equal(branchDecision({ ahead: 0, behind: 0, dirty: true }), "run-gate");
  assert.equal(branchDecision({ ahead: 2, behind: 1, dirty: false }), "merge-develop");
  assert.equal(branchDecision({ ahead: 0, behind: 1, dirty: true }), "merge-develop");
  assert.equal(branchDecision({ ahead: 2, behind: 0, dirty: false }), "run-gate");
});

test("a green run is reused only for the same commit, develop and a clean tree", () => {
  const last = { head: "h1", develop: "d1" };
  assert.equal(isCachedGreen(last, { head: "h1", develop: "d1", dirty: false }), true);
  assert.equal(isCachedGreen(last, { head: "h1", develop: "d1", dirty: true }), false);
  assert.equal(isCachedGreen(last, { head: "h2", develop: "d1", dirty: false }), false);
  assert.equal(isCachedGreen(last, { head: "h1", develop: "d2", dirty: false }), false);
  assert.equal(isCachedGreen(undefined, { head: "h1", develop: "d1", dirty: false }), false);
});

test("gate output parsing", () => {
  assert.deepEqual(parseGateOutput("x\nGATE_GREEN (12s)\n", 0), { status: "green" });
  assert.deepEqual(parseGateOutput("FAIL ruff\r\nGATE_FAILED stage0 ruff-format\r\n", 1), {
    status: "failed",
    stage: "stage0",
    check: "ruff-format",
  });
  assert.deepEqual(parseGateOutput("GATE_FAILED interrupted", 130), {
    status: "failed",
    stage: "interrupted",
    check: "",
  });
  assert.deepEqual(parseGateOutput("Git Bash not found", 64), { status: "unknown" });
  // GATE_GREEN with a failing exit code is not green.
  assert.deepEqual(parseGateOutput("GATE_GREEN (1s)", 1), { status: "unknown" });
});
