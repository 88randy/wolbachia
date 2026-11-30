import assert from "node:assert/strict";
import { test } from "node:test";
import { CatalogUnavailableError } from "../src/features/ovitrap-check/ports.ts";
import type { OvitrapStore } from "../src/features/ovitrap-check/store.ts";
import { actionErrorKey } from "../src/features/ovitrap-check/action-error-key.ts";
import { hasCaptureConfig } from "../src/features/ovitrap-check/capture-config.ts";
import { ASSIGNMENT, CATALOG, RULES } from "./support/m-08-fixtures.ts";
import { currentEventId, harness, publishSnapshots } from "./support/m-08-harness.ts";

const OVITRAP_ID = "44444444-4444-4444-8444-444444444444";

function deferred() {
  let release: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

/** A phone like a fresh install: the route is downloaded, the catalog and rules are not. */
async function freshPhone(download: (store: OvitrapStore) => Promise<void>) {
  let store: OvitrapStore | null = null;
  let calls = 0;
  const h = await harness(undefined, {
    refresh: () => {
      calls++;
      if (!store) throw new Error("store not ready");
      return download(store);
    },
  });
  store = h.store;
  await publishSnapshots(h.store, { catalog: null, rules: null, assignment: ASSIGNMENT });
  return { ...h, calls: () => calls };
}
const saveBody = (store: OvitrapStore) => store.saveSnapshots({ catalog: CATALOG, rules: RULES });

void test("route/scanner entry on a fresh store downloads the catalog first, then creates the draft", async () => {
  const gate = deferred();
  const started = deferred();
  const h = await freshPhone(async (store) => {
    started.release();
    await gate.promise;
    await saveBody(store);
  });
  let isDone = false;
  const start = h.service.startCheck(OVITRAP_ID, true, null).then((snapshot) => {
    isDone = true;
    return snapshot;
  });
  await started.promise;
  assert.equal(isDone, false, "the draft waits for the download");
  assert.equal((await h.store.read()).draft, null);
  gate.release();
  const snapshot = await start;
  assert.ok(snapshot.draft?.catalog?.findings.length, "findings are not empty");
  assert.equal(snapshot.draft.rules?.version, RULES.version);
});

void test("offline with no snapshot: the start is refused with the message and no draft", async () => {
  const h = await freshPhone(() => Promise.reject(new Error("Network request failed")));
  await assert.rejects(h.service.startCheck(OVITRAP_ID, true, null), CatalogUnavailableError);
  await assert.rejects(h.service.startPlace(null), CatalogUnavailableError);
  assert.equal((await h.store.read()).draft, null);
  assert.equal(actionErrorKey(new CatalogUnavailableError()), "mobile.ovitrap.catalogUnavailable");
});

void test("a 304 without a stored body never counts as a snapshot", async () => {
  const h = await freshPhone(() => Promise.resolve()); // answered, nothing saved
  await assert.rejects(h.service.startCheck(OVITRAP_ID, true, null), CatalogUnavailableError);
  assert.equal((await h.store.read()).draft, null);
  assert.equal(h.calls(), 1);
});

void test("with a snapshot on the phone the start never waits for the network", async () => {
  const h = await freshPhone(() => Promise.reject(new Error("must not be called")));
  await saveBody(h.store);
  const snapshot = await h.service.startCheck(OVITRAP_ID, true, null);
  assert.ok(snapshot.draft);
  assert.equal(h.calls(), 0);
});

/** The device bug: a draft that exists but kept no catalog (and "Terminar o descartar" reopens it). */
async function stuckDraft(download: (store: OvitrapStore) => Promise<void>) {
  const h = await freshPhone(download);
  await saveBody(h.store);
  const started = await h.service.startCheck(OVITRAP_ID, true, null);
  const stored = await h.store.read();
  assert.ok(started.draft && stored.draftVersion !== null);
  const stuck = { ...started.draft, catalog: null, rules: null, otherText: "my answer" };
  assert.equal(await h.store.update(stuck, stored.draftVersion), true);
  return h;
}

void test("a stuck draft adopts the copy on the phone without any network", async () => {
  const h = await stuckDraft(() => Promise.reject(new Error("must not be called")));
  const before = h.calls();
  const snapshot = await h.service.rehydrateSnapshots(await currentEventId(h.store));
  assert.equal(h.calls(), before);
  assert.ok(snapshot.draft?.catalog?.findings.length);
  assert.equal(snapshot.draft.otherText, "my answer");
});

void test("a stuck draft downloads once online, keeps its answers and is not refreshed after", async () => {
  const h = await stuckDraft(async (store) => saveBody(store));
  await publishSnapshots(h.store, { catalog: null, rules: null, assignment: ASSIGNMENT });
  const before = h.calls();
  const snapshot = await h.service.rehydrateSnapshots(await currentEventId(h.store));
  assert.equal(h.calls(), before + 1);
  assert.ok(snapshot.draft?.catalog?.findings.length);
  assert.equal(snapshot.draft.otherText, "my answer");
  await h.service.rehydrateSnapshots(await currentEventId(h.store));
  assert.equal(h.calls(), before + 1, "a draft with its lists is never refreshed mid-capture");
});

void test("a stuck draft offline stays as it is and can be discarded", async () => {
  let isOnline = true;
  const h = await stuckDraft(async (store) => {
    if (!isOnline) throw new Error("Network request failed");
    await saveBody(store);
  });
  // The phone lost its copy as well as the draft's.
  await publishSnapshots(h.store, { catalog: null, rules: null, assignment: ASSIGNMENT });
  isOnline = false;
  const eventId = await currentEventId(h.store);
  await assert.rejects(h.service.rehydrateSnapshots(eventId), CatalogUnavailableError);
  const stored = (await h.store.read()).draft;
  assert.equal(hasCaptureConfig(stored ?? { catalog: null, rules: null }), false);
  assert.equal(stored?.otherText, "my answer");
  await h.service.discardStale(eventId);
  assert.equal((await h.store.read()).draft, null);
});
