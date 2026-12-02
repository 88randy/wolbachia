import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAssignment } from "../src/features/day/assignment-parser.ts";
import { startRoute } from "../src/features/day/start-route.ts";
import { DayStore } from "../src/features/day/store.ts";
import type { AssignedTask } from "../src/features/day/types.ts";
import { createTestDatabase } from "./support/sqlite-executor.ts";
import { makeDraft, POINT } from "./support/m-08-fixtures.ts";
import { fixtureBundle } from "./support/lifecycle-capture-fixture.ts";

const TIME = new Date("2026-11-30T12:00:00.000Z");
const ROW = {
  id: "remove-task",
  kind: "task",
  code: POINT.code,
  point: POINT.id,
  quadrant_id: POINT.id,
  courier: "courier-1",
  revision: 1,
  action: "remove",
  date: "2026-12-02",
  category: null,
  is_completed: false,
};
const TASK: AssignedTask = {
  id: "remove-task",
  point_code: POINT.code,
  point_id: POINT.id,
  courier: "courier-1",
  action: "remove",
  date: "2026-12-02",
  risk: "normal",
  version: "1",
  quadrant_id: POINT.id,
  history: [],
};

void test("the assignment parser accepts a remove task and still rejects unknown actions", () => {
  assert.equal(parseAssignment(ROW)?.action, "remove");
  assert.equal(parseAssignment({ ...ROW, action: "burn" }), null);
});

void test("a remove task opens the removal capture of its ovitrap, else the QR scanner", () => {
  assert.deepEqual(startRoute({ ...TASK, ovitrap_id: "trap-1" }), {
    name: "ovitrapRemove",
    ovitrapId: "trap-1",
    manualCapture: false,
  });
  assert.deepEqual(startRoute(TASK), { name: "qrScanner" });
  assert.deepEqual(startRoute({ ...TASK, action: "check" }), { name: "qrScanner" });
});

void test("only a remove task carries the unique current ovitrap id of its point", async () => {
  const db = await createTestDatabase();
  const store = new DayStore(db);
  const base = fixtureBundle(makeDraft({ deviceTime: TIME.toISOString() }).assignment);
  const trap = { ...base.ovitraps[0], code: "OVT-0010" };
  const body = { ...base, assignments: [ROW], ovitraps: [trap] };
  await store.replace(body, TIME);
  assert.equal((await store.read()).tasks[0]?.task.ovitrap_id, trap.id);
  await store.replace({ ...body, assignments: [{ ...ROW, action: "check" }] }, TIME);
  assert.equal((await store.read()).tasks[0]?.task.ovitrap_id, undefined);
  await store.replace({ ...body, ovitraps: [{ ...trap, is_retired: true }] }, TIME);
  assert.equal((await store.read()).tasks[0]?.task.ovitrap_id, undefined);
  const second = {
    ...trap,
    id: "00000000-0000-4000-8000-000000000099",
    client_uuid: "00000000-0000-4000-8000-000000000099",
  };
  await store.replace({ ...body, ovitraps: [trap, second] }, TIME);
  assert.equal((await store.read()).tasks[0]?.task.ovitrap_id, undefined, "ambiguous: scan the QR");
});
