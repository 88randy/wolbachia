import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { EvidenceCapture } from "../src/attachments/capture-evidence.ts";
import { createPhotoAcquisitionPort } from "../src/attachments/photo-acquisition.ts";
import { departureGate } from "../src/features/shift-open/domain.ts";
import { ShiftOpenService } from "../src/features/shift-open/service.ts";
import { ShiftOpenStore } from "../src/features/shift-open/store.ts";
import { SyncEngine } from "../src/sync/sync-engine.ts";
import { deferred } from "./support/auth-fakes.ts";
import { attachmentHarness, EVIDENCE_ID, NOW, OWNER } from "./support/attachment-fixtures.ts";
import { makeEnvelope } from "./support/factories.ts";

type Harness = Awaited<ReturnType<typeof attachmentHarness>>;
const ITEM = {
  code: "brakes",
  label_es: "Frenos",
  label_en: "Brakes",
  is_other: false,
  requires_photo: false,
};

function camera(source: string) {
  return createPhotoAcquisitionPort({
    uuid: () => EVIDENCE_ID,
    canStart: () => true,
    picker: {
      getPendingResultAsync: () => Promise.resolve(null),
      getCameraPermissionsAsync: () => Promise.resolve({ granted: true, canAskAgain: true }),
      requestCameraPermissionsAsync: () => Promise.reject(new Error("Unexpected permission")),
      launchCameraAsync: () =>
        Promise.resolve({
          canceled: false,
          assets: [{ uri: pathToFileURL(source).href, width: 1, height: 1 }],
        }),
    },
  });
}
async function shiftOn(h: Harness, port = camera(h.source)) {
  const store = new ShiftOpenStore(h.db);
  await store.saveCatalog({ version: "v1", items: [ITEM] });
  const engine = new SyncEngine({
    pass: {
      ...h,
      now: () => NOW,
      deviceId: OWNER.deviceId,
      transport: () => Promise.reject(new Error("No network in this test")),
    },
    hasSession: () => false,
    hasServer: () => true,
    hasPendingFinalUpload: () => Promise.resolve(false),
    random: () => 0,
    schedule: () => () => undefined,
    report: () => undefined,
  });
  let ids = 0;
  const service = new ShiftOpenService({
    store,
    engine,
    now: () => NOW,
    uuid: () => `aaaaaaaa-aaaa-4aaa-8aaa-${String(++ids).padStart(12, "0")}`,
    maps: { prepare: () => Promise.reject(new Error("Unused map")) },
    evidence: { port, attachments: { ...h, capture: new EvidenceCapture(h) } as never },
  });
  await service.start();
  await service.update({ motorcycle_code: "M-03" });
  await service.update({ checks: [{ item: "brakes", result: "ok" }], odometer_km: "12480" });
  return { service, store };
}

void test("a captured odometer photo is adopted, declared as evidence_ids and bound atomically with the opening, across restart", async (test) => {
  const h = await attachmentHarness(test);
  const { service } = await shiftOn(h);
  assert.equal(await service.capturePhoto(new AbortController().signal), "captured");
  assert.deepEqual((await service.read()).draft?.photoRefs, [EVIDENCE_ID]);
  const [file] = await h.db.query("SELECT id,state,draft_id FROM attachment_file");
  assert.equal(file?.id, EVIDENCE_ID);
  assert.equal(file.state, "ready");
  const opened = await service.open();
  assert.ok(opened.opening);
  assert.deepEqual(opened.opening.envelope.payload.evidence_ids, [EVIDENCE_ID]);
  assert.equal(file.draft_id, opened.opening.envelope.id);
  const reopened = await h.reopen();
  const [binding] = await reopened.db.query("SELECT evidence_id,event_id FROM attachment_event");
  assert.deepEqual(
    [binding?.evidence_id, binding?.event_id],
    [EVIDENCE_ID, opened.opening.envelope.id],
  );
  // Pending upload waits for the file; it never counts as verified.
  assert.equal(
    (await reopened.outbox.claimPending(10, await reopened.session.selection())).length,
    0,
  );
});

void test("an opening without a photo keeps its payload unchanged", async (test) => {
  const h = await attachmentHarness(test);
  const { service } = await shiftOn(h);
  const opened = await service.open();
  assert.equal("evidence_ids" in (opened.opening?.envelope.payload ?? {}), false);
});

for (const type of ["ovitrap.check", "shift.close"]) {
  void test(`pending opening evidence holds later ${type} until the opening receipt`, async (test) => {
    const h = await attachmentHarness(test);
    const { service } = await shiftOn(h);
    assert.equal(await service.capturePhoto(new AbortController().signal), "captured");
    const { opening } = await service.open();
    assert.ok(opening);
    const later = makeEnvelope({ type, shift_id: opening.envelope.shift_id, payload: {} });
    await h.outbox.enqueue(later);
    const selection = await h.session.selection();
    assert.deepEqual(await h.outbox.claimPending(50, selection), []);

    const unrelated = makeEnvelope();
    await h.outbox.enqueue(unrelated);
    assert.deepEqual(
      (await h.outbox.claimPending(50, selection)).map((event) => event.envelope.id),
      [unrelated.id],
    );
    const fence = await h.session.capture();
    const attemptVersion = await h.store.beginAttempt(EVIDENCE_ID, fence);
    assert.ok(attemptVersion);
    assert.equal(
      await h.store.saveProgress({
        id: EVIDENCE_ID,
        fence,
        state: "verified",
        verifiedAt: NOW.toISOString(),
        attemptVersion,
      }),
      true,
    );
    assert.deepEqual(
      (await h.outbox.claimPending(50, selection)).map((event) => event.envelope.id),
      [opening.envelope.id],
    );
    assert.deepEqual(await h.outbox.claimPending(50, selection), []);
    await h.outbox.settle([
      { id: opening.envelope.id, action: "accept", result: { code: "accepted", params: {} } },
    ]);
    assert.deepEqual(
      (await h.outbox.claimPending(50, selection)).map((event) => event.envelope.id),
      [later.id],
    );
  });
}

void test("a camera result cannot join a draft whose motorcycle was replaced while the camera was open", async (test) => {
  const h = await attachmentHarness(test);
  const shot = deferred<{ id: string; fileRef: string }>();
  const opened = deferred<undefined>();
  const { service } = await shiftOn(h, {
    capture: () => {
      opened.resolve(undefined);
      return shot.promise;
    },
  });
  const capture = service.capturePhoto(new AbortController().signal);
  await opened.promise;
  await service.update({ motorcycle_code: "M-04" });
  shot.resolve({ id: EVIDENCE_ID, fileRef: h.source });
  assert.equal(await capture, "cancelled");
  assert.deepEqual((await service.read()).draft?.photoRefs, []);
  assert.deepEqual(await h.db.query("SELECT id FROM attachment_file"), []);
});

void test("an adopted odometer photo is cancelled when its actor is invalidated before draft publication", async (test) => {
  const h = await attachmentHarness(test);
  const publication = deferred<undefined>();
  const resume = deferred<undefined>();
  const { service } = await shiftOn({
    ...h,
    db: {
      ...h.db,
      runAtomically: async (statements) => {
        if (statements.some(({ sql }) => sql.includes("json_insert(draft, '$.photoRefs[#]'"))) {
          publication.resolve(undefined);
          await resume.promise;
        }
        await h.db.runAtomically(statements);
      },
    },
  });
  const capture = service.capturePhoto(new AbortController().signal);
  await publication.promise;
  h.setIdentity(null);
  await h.session.selection();
  resume.resolve(undefined);
  assert.equal(await capture, "cancelled");
  assert.deepEqual((await service.read()).draft?.photoRefs, []);
  const [file] = await h.db.query("SELECT id,state FROM attachment_file");
  assert.deepEqual([file?.id, file?.state], [EVIDENCE_ID, "ready"]);
  assert.deepEqual(await h.db.query("SELECT evidence_id FROM attachment_event"), []);
});

void test("without the evidence journal the photo is unavailable, and old camera URIs never count", async (test) => {
  const h = await attachmentHarness(test);
  const { service, store } = await shiftOn(h);
  const draft = (await service.read()).draft;
  assert.ok(draft);
  const legacy = { ...draft, photoRefs: ["file:///cache/camera.jpg"] };
  assert.equal(
    departureGate({
      draft: legacy,
      catalog: { version: "v1", items: [{ ...ITEM, requires_photo: true }] },
      map: null,
      requiresOfflineMap: false,
      isOpened: false,
    }),
    "photo",
  );
  await store.saveDraft(legacy);
  const bare = new ShiftOpenService({
    store,
    engine: {} as never,
    now: () => NOW,
    uuid: () => EVIDENCE_ID,
    maps: { prepare: () => Promise.reject(new Error("Unused map")) },
  });
  assert.equal(await bare.capturePhoto(new AbortController().signal), "unavailable");
});
