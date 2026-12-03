import assert from "node:assert/strict";
import { test } from "node:test";
import { createMobileApiClient } from "../src/api/create-api-client.ts";
import { downloadLabels } from "../src/features/ovitrap-check/label-download.ts";
import {
  findBagLabel,
  LabelPoolStore,
  normalizeBagCode,
  readLabelPool,
} from "../src/features/ovitrap-check/label-pool.ts";
import { resultMessageKey } from "../src/sync/inbox-model.ts";
import { currentEventId, harness } from "./support/m-08-harness.ts";

const ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OVT_ID = "77777777-7777-4777-8777-777777777777";

void test("typed bag input is trimmed and uppercased; the pool matches exactly", () => {
  assert.equal(normalizeBagCode("  b-0042\n"), "B-0042");
  const pool = [{ id: ID, code: "B-0042" }];
  assert.equal(findBagLabel(pool, " b-0042 ")?.id, ID);
  assert.equal(findBagLabel(pool, "B-042"), null);
  assert.equal(findBagLabel(pool, ID), null);
});

void test("a bag pool keeps its own store and a malformed bag row refuses the whole pool", async () => {
  assert.deepEqual(readLabelPool({ labels: [{ id: ID.toUpperCase(), code: "B-0042" }] }, "bag"), [
    { id: ID, code: "B-0042" },
  ]);
  assert.throws(() => readLabelPool({ labels: [{ id: ID, code: "B 42" }] }, "bag"));
  assert.throws(() => readLabelPool({ labels: [{ id: ID, code: "B-0042" }] }));
  const { db } = await harness();
  await new LabelPoolStore(db, "bag").save([{ id: ID, code: "B-0042" }]);
  assert.deepEqual(await new LabelPoolStore(db).read(), []);
  assert.equal((await new LabelPoolStore(db, "bag").read()).length, 1);
});

const paths: string[] = [];
function serve(request: Request): Promise<Response> {
  const url = new URL(request.url);
  paths.push(url.pathname);
  const labels = url.pathname.endsWith("/bag-labels/")
    ? [{ id: ID, code: "B-0042", created_at: "2026-12-03T00:00:00Z" }]
    : [{ id: OVT_ID, code: "OVT-0001" }];
  return Promise.resolve(Response.json({ labels }));
}

void test("the pools refresh while a capture is open, without touching the draft", async () => {
  const calls: string[] = [];
  const h = await harness(undefined, {
    refreshLabels: async () => {
      calls.push("labels");
      await downloadLabels(
        { run: (call) => call() },
        createMobileApiClient({ baseUrl: "https://api.test", fetch: serve }),
        { ovitrap: new LabelPoolStore(h.db), bag: new LabelPoolStore(h.db, "bag") },
      );
    },
  });
  await h.service.startCheck(
    "44444444-4444-4444-8444-444444444444",
    true,
    await currentEventId(h.store),
  );
  const before = (await h.store.read()).draft;
  assert.ok(before);
  await h.service.refreshInBackground();
  assert.deepEqual(calls, ["labels"]);
  assert.deepEqual(paths, ["/api/v1/field/ovitrap-labels/", "/api/v1/field/bag-labels/"]);
  assert.deepEqual(await new LabelPoolStore(h.db, "bag").read(), [{ id: ID, code: "B-0042" }]);
  assert.deepEqual(await new LabelPoolStore(h.db).read(), [{ id: OVT_ID, code: "OVT-0001" }]);
  assert.deepEqual((await h.store.read()).draft, before);
});

void test("a failed bag download keeps the previous bag pool and still stores the ovitrap pool", async () => {
  const h = await harness();
  const bag = new LabelPoolStore(h.db, "bag");
  await bag.save([{ id: ID, code: "B-0042" }]);
  const fetch = (request: Request) =>
    Promise.resolve(
      request.url.endsWith("/bag-labels/")
        ? new Response("{}", { status: 500 })
        : Response.json({ labels: [{ id: OVT_ID, code: "OVT-0001" }] }),
    );
  await downloadLabels(
    { run: (call) => call() },
    createMobileApiClient({ baseUrl: "https://api.test", fetch }),
    { ovitrap: new LabelPoolStore(h.db), bag },
  );
  assert.deepEqual(await bag.read(), [{ id: ID, code: "B-0042" }]);
  assert.equal((await new LabelPoolStore(h.db).read()).length, 1);
});

void test("the bag label result codes have their own messages", () => {
  for (const code of [
    "ovitrap_bag_label_used",
    "ovitrap_bag_label_unknown",
    "ovitrap_bag_label_mismatch",
  ])
    assert.notEqual(resultMessageKey({ code, params: {} }), null, code);
});
