import assert from "node:assert/strict";
import { test } from "node:test";
import { AttachmentStore } from "../src/attachments/attachment-store.ts";
import { setStatement } from "../src/db/kv-store.ts";
import { DayBundleService } from "../src/features/day/bundle-service.ts";
import { DayStore } from "../src/features/day/store.ts";
import { OvitrapStore } from "../src/features/ovitrap-check/store.ts";
import { readScannerResources } from "../src/features/scanner/resource-source.ts";
import { ScannerService } from "../src/features/scanner/service.ts";
import { sampleScannerRoute } from "../src/features/scanner/sample-route.ts";
import { OvitrapDraftBuffer } from "../src/features/ovitrap-check/draft-buffer.ts";
import { readSupplyAssignment } from "../src/features/supply-receipt/projection-contract.ts";
import { invalidateSupplyProjection } from "../src/features/supply-receipt/projection-state.ts";
import { createStores } from "./support/factories.ts";
import { CONTRACT_IDS } from "./support/lifecycle-contract-fixtures.ts";
import {
  PROJECTION_IDENTITY,
  PROJECTION_NOW,
  PROJECTION_POINT,
  PROJECTION_TRAP,
  projectionBundle,
} from "./support/lifecycle-projection-fixtures.ts";
import { ASSIGNMENT, CATALOG, RULES, makeDraft } from "./support/m-08-fixtures.ts";
import { releasePins } from "./support/release-fixtures.ts";

const id = (suffix: number) => `10000000-0000-4000-8000-${String(suffix).padStart(12, "0")}`;
const POINT = { id: PROJECTION_POINT.id, code: PROJECTION_POINT.code, lat: 19, lng: -99 };
const CURRENT_ASSIGNMENT = {
  ...ASSIGNMENT,
  points: [POINT],
  ovitraps: [{ id: PROJECTION_TRAP.id, point: POINT }],
};
function supplyAssignment() {
  return {
    id: id(1),
    courier_id: PROJECTION_IDENTITY.owner.userId,
    organization_id: PROJECTION_IDENTITY.owner.organizationId,
    origin_id: id(2),
    center_id: CONTRACT_IDS.center,
    quadrant_id: null,
    date: "2026-11-06",
    shift_id: null,
    revision: 1,
    version_id: id(3),
    planning_proof: {},
    lines: [
      { id: id(4), lot_id: id(5), piece_id: null, unit_version_id: id(6), quantity: "2.000000" },
    ],
    reconciliation: null,
    releases: [],
    receipts: [],
  };
}
async function scannerFixture(isRetired = false) {
  const { db } = await createStores();
  const capture = new OvitrapStore(db);
  await capture.publishSnapshots(
    { assignment: CURRENT_ASSIGNMENT, catalog: CATALOG, rules: RULES },
    await capture.assignmentAuthority(),
  );
  const profile = {
    issuer: PROJECTION_IDENTITY.owner.issuer,
    sessionId: PROJECTION_IDENTITY.sessionId,
    userId: PROJECTION_IDENTITY.owner.userId,
    organization: {
      id: PROJECTION_IDENTITY.owner.organizationId,
      timezone: "America/Mexico_City",
      epi_week: "iso",
    },
    permissions: ["supply_assignment.receive", "field.upload"],
  };
  await db.runAtomically([setStatement("session_profile", JSON.stringify(profile))]);
  await new AttachmentStore(db).bindSession(PROJECTION_IDENTITY);
  const own = supplyAssignment();
  const body = {
    ...projectionBundle(),
    ovitraps: [{ ...PROJECTION_TRAP, is_retired: isRetired }],
    supplies: [
      own,
      { ...own, id: id(7), courier_id: id(8) },
      { ...own, id: id(9), organization_id: id(10) },
    ],
  };
  const bundle = new DayBundleService({
    store: new DayStore(db),
    now: () => PROJECTION_NOW,
    getCaptureIdentity: () => PROJECTION_IDENTITY,
    transport: () => Promise.resolve({ kind: "bundle", body }),
  });
  await bundle.refresh();
  const read = () =>
    bundle.captureLifecycleSource()(null, (turn) => readScannerResources(db, turn));
  return { db, capture, bundle, body, read };
}

void test("M07 local resources retain actual supply pins and exclude foreign or wrong-courier custody", async () => {
  const fixture = await scannerFixture();
  const resources = await fixture.read();
  const scanner = new ScannerService({
    read: () => fixture.bundle.captureLifecycleSource(),
    resources: (turn) => readScannerResources(fixture.db, turn),
    bag: () => Promise.reject(new Error("Supply routing cannot resolve a bag.")),
    ovitrap: {
      draftBuffer: new OvitrapDraftBuffer(),
      update: () => Promise.reject(new Error("Supply routing cannot edit a capture.")),
      startCheck: () => Promise.reject(new Error("Supply routing cannot begin a capture.")),
      enterBag: () => Promise.reject(new Error("Supply routing cannot change a bag.")),
      bindLabel: () => Promise.reject(new Error("Supply routing cannot bind a label.")),
      usedPointCode: () => Promise.resolve(null),
    },
  });
  assert.deepEqual(
    await scanner.open({
      input: { value: `wbf:1:lot:${id(5)}`, isManual: false },
      eventId: null,
      isCurrent: () => true,
    }),
    { route: { name: "supplyDetail", lotId: id(5) } },
  );
  for (const kind of ["lot", "release-device", "sample"])
    assert.deepEqual(await scanner.resolve({ value: `wbf:1:${kind}:${id(99)}`, isManual: false }), {
      error: "unavailable",
    });
  assert.deepEqual(resources, [
    {
      kind: "ovitrap",
      id: PROJECTION_TRAP.id,
      code: PROJECTION_POINT.code,
      shortCode: null,
      isRetired: false,
    },
    {
      kind: "lot",
      id: id(5),
      code: null,
      supply: {
        assignmentId: id(1),
        revision: 1,
        date: "2026-11-06",
        lineId: id(4),
        unitId: id(6),
        expected: "2.000000",
        supplyName: null,
        unitLabel: null,
        expiryDate: null,
        expiryState: "unknown",
      },
    },
  ]);
  assert.equal((await fixture.db.query("SELECT * FROM outbox_event")).length, 0);
  const [originalLine] = supplyAssignment().lines;
  assert.ok(originalLine);
  fixture.body.supplies = [
    {
      ...supplyAssignment(),
      lines: [...supplyAssignment().lines, { ...originalLine, id: id(11) }],
    },
  ];
  await fixture.bundle.refresh(true);
  assert.equal(
    (await fixture.read()).filter((resource) => resource.kind === "lot").length,
    2,
    "the routing domain must see ambiguous lot lines rather than an arbitrary first match",
  );
});

const METADATA = {
  lot_code: "L-SYN-7",
  supply_name: "Synthetic bag of eggs",
  unit_version_label: "Bag of 500",
  expiry_date: "2026-12-09",
  expiry_state: "known",
};
function lotScanner(fixture: Awaited<ReturnType<typeof scannerFixture>>) {
  return new ScannerService({
    read: () => fixture.bundle.captureLifecycleSource(),
    resources: (turn) => readScannerResources(fixture.db, turn),
    bag: () => Promise.reject(new Error("Lot lookup cannot resolve a bag.")),
    ovitrap: {
      draftBuffer: new OvitrapDraftBuffer(),
      update: () => Promise.reject(new Error("Lot lookup cannot edit a capture.")),
      startCheck: () => Promise.reject(new Error("Lot lookup cannot begin a capture.")),
      enterBag: () => Promise.reject(new Error("Lot lookup cannot change a bag.")),
      bindLabel: () => Promise.reject(new Error("Lot lookup cannot bind a label.")),
      usedPointCode: () => Promise.resolve(null),
    },
  });
}
function withMetadata(assignment: ReturnType<typeof supplyAssignment>, metadata: object) {
  return { ...assignment, lines: assignment.lines.map((line) => ({ ...line, ...metadata })) };
}

void test("M07 supplies2 metadata reaches P12 and one exact typed lot code resolves offline", async () => {
  const fixture = await scannerFixture();
  const own = withMetadata(supplyAssignment(), METADATA);
  fixture.body.supplies = [
    own,
    // Foreign and wrong-courier rows carry real-looking codes; they must stay unavailable.
    withMetadata(
      { ...supplyAssignment(), id: id(7), courier_id: id(8) },
      {
        ...METADATA,
        lot_code: "L-OTHER",
      },
    ),
    withMetadata(
      { ...supplyAssignment(), id: id(9), organization_id: id(10) },
      {
        ...METADATA,
        lot_code: "L-FOREIGN",
      },
    ),
  ];
  await fixture.bundle.refresh(true);
  const lot = (await fixture.read()).find(({ kind }) => kind === "lot");
  assert.deepEqual(lot, {
    kind: "lot",
    id: id(5),
    code: "L-SYN-7",
    supply: {
      assignmentId: id(1),
      revision: 1,
      date: "2026-11-06",
      lineId: id(4),
      unitId: id(6),
      expected: "2.000000",
      supplyName: "Synthetic bag of eggs",
      unitLabel: "Bag of 500",
      expiryDate: "2026-12-09",
      expiryState: "known",
    },
  });
  const scanner = lotScanner(fixture);
  for (const typed of ["L-SYN-7", "  l-syn-7 ", "L-Syn-7"])
    assert.deepEqual(
      await scanner.open({
        input: { value: typed, isManual: true },
        eventId: null,
        isCurrent: () => true,
      }),
      { route: { name: "supplyDetail", lotId: id(5) } },
    );
  for (const typed of ["L-OTHER", "L-FOREIGN", "L-UNKNOWN", "L-SYN"])
    assert.deepEqual(await scanner.resolve({ value: typed, isManual: true }), {
      error: "unavailable",
    });
  assert.equal((await fixture.db.query("SELECT * FROM outbox_event")).length, 0);
});

void test("M07 lot codes equal after case folding are ambiguous and stay unavailable", async () => {
  const fixture = await scannerFixture();
  const first = withMetadata(supplyAssignment(), METADATA);
  const second = withMetadata(
    {
      ...supplyAssignment(),
      id: id(20),
      version_id: id(21),
      lines: supplyAssignment().lines.map((line) => ({ ...line, id: id(22), lot_id: id(23) })),
    },
    { ...METADATA, lot_code: "l-syn-7" },
  );
  fixture.body.supplies = [first, second];
  await fixture.bundle.refresh(true);
  const scanner = lotScanner(fixture);
  for (const typed of ["L-SYN-7", "l-syn-7"])
    assert.deepEqual(await scanner.resolve({ value: typed, isManual: true }), {
      error: "unavailable",
    });
  // Each QR identity is still exact.
  assert.equal(
    "resource" in (await scanner.resolve({ value: `wbf:1:lot:${id(23)}`, isManual: false })),
    true,
  );
});

void test("M07 a missing expiry stays unknown and older rows need a full supplies2 bootstrap", async () => {
  const fixture = await scannerFixture();
  // A row without metadata (older producer) is read as not recorded, never as non-expiring.
  const lot = (await fixture.read()).find(({ kind }) => kind === "lot");
  assert.ok(lot?.supply);
  assert.equal(lot.code, null);
  assert.equal(lot.supply.expiryState, "unknown");
  assert.equal(lot.supply.expiryDate, null);
  const store = new DayStore(fixture.db);
  assert.equal(await store.needsSupplyBootstrap(), false);
  // Readiness written by an app before supplies2 has no contract marker: rows are unreadable
  // and the next refresh must request a body even if the server would answer 304.
  await fixture.db.runAtomically([
    {
      sql: "UPDATE kv SET value=json_remove(value,'$.contract') WHERE key='supply_receipt_projection'",
    },
  ]);
  assert.equal(await store.needsSupplyBootstrap(), true);
  assert.deepEqual(
    (await fixture.read()).filter(({ kind }) => kind === "lot"),
    [],
  );
  fixture.body.supplies = [withMetadata(supplyAssignment(), METADATA)];
  await fixture.bundle.refresh();
  assert.equal(await store.needsSupplyBootstrap(), false);
  assert.equal((await fixture.read()).find(({ kind }) => kind === "lot")?.code, "L-SYN-7");
  assert.throws(() =>
    readSupplyAssignment(withMetadata(supplyAssignment(), { ...METADATA, expiry_date: null })),
  );
  assert.throws(() =>
    readSupplyAssignment(
      withMetadata(supplyAssignment(), { ...METADATA, expiry_state: "not_applicable" }),
    ),
  );
});

void test("M07 scope removal clears readable lot metadata and keeps the open capture draft", async () => {
  const fixture = await scannerFixture();
  fixture.body.supplies = [withMetadata(supplyAssignment(), METADATA)];
  await fixture.bundle.refresh(true);
  await fixture.capture.begin(
    makeDraft({ point: POINT, ovitrapId: PROJECTION_TRAP.id, assignment: CURRENT_ASSIGNMENT }),
  );
  const scanner = lotScanner(fixture);
  assert.ok("resource" in (await scanner.resolve({ value: "L-SYN-7", isManual: true })));
  // A changes page under another scope revision invalidates the supplies projection.
  await fixture.db.runAtomically([invalidateSupplyProjection]);
  assert.deepEqual(await scanner.resolve({ value: "L-SYN-7", isManual: true }), {
    error: "unavailable",
  });
  assert.ok((await fixture.capture.read()).draft, "the recoverable draft is kept");
});

void test("M07 bag routing uses only current assignment and an unsaved canonically scoped capture", async () => {
  const fixture = await scannerFixture();
  await fixture.capture.begin(
    makeDraft({ point: POINT, ovitrapId: PROJECTION_TRAP.id, assignment: CURRENT_ASSIGNMENT }),
  );
  const bags = () =>
    fixture.read().then((resources) => resources.filter(({ kind }) => kind === "bag"));
  assert.deepEqual(
    await bags(),
    CURRENT_ASSIGNMENT.bags.map((bag) => ({ kind: "bag", ...bag })),
  );
  await fixture.capture.publishSnapshots(
    { assignment: { ...CURRENT_ASSIGNMENT, bags: [] }, catalog: CATALOG, rules: RULES },
    await fixture.capture.assignmentAuthority(),
  );
  await fixture.bundle.refresh(true);
  assert.deepEqual(await bags(), [], "historical draft assignment cannot restore a removed bag");
});

void test("M07 retired identity stays explicit and stale authority or storage failures cannot yield resources", async () => {
  const fixture = await scannerFixture(true);
  assert.equal((await fixture.read()).find(({ kind }) => kind === "ovitrap")?.isRetired, true);
  const turn = await fixture.bundle.captureLifecycleSource()(null, (source) =>
    Promise.resolve(source),
  );
  const broken = { ...fixture.db, query: () => Promise.reject(new Error("storage read failed")) };
  await assert.rejects(readScannerResources(broken, turn), /storage read failed/);
  await fixture.bundle.clearSessionData();
  await assert.rejects(readScannerResources(fixture.db, turn));
});

void test("M10 release-device QR and exact manual code route only downloaded paired identity without touching an ovitrap draft", async () => {
  const fixture = await scannerFixture();
  const pins = releasePins();
  const permit = {
    ...pins.permit,
    center_id: CONTRACT_IDS.center,
    quadrant_id: CONTRACT_IDS.quadrant,
  };
  Object.assign(fixture.body, { permits: [permit], eligibility: [] });
  await fixture.db.runAtomically([
    {
      sql: "UPDATE kv SET value=json_set(value,'$.permissions',json(?)) WHERE key='session_profile'",
      params: [JSON.stringify(["field_event.sync", "field.upload", "supply_assignment.receive"])],
    },
  ]);
  await fixture.bundle.refresh(true);
  const scanner = new ScannerService({
    read: () => fixture.bundle.captureLifecycleSource(),
    resources: (turn) => readScannerResources(fixture.db, turn),
    bag: () => Promise.reject(new Error("Unrelated bag")),
    ovitrap: {
      draftBuffer: new OvitrapDraftBuffer(),
      update: () => Promise.reject(new Error("Unrelated draft write")),
      startCheck: () => Promise.reject(new Error("Unrelated ovitrap")),
      enterBag: () => Promise.reject(new Error("Unrelated bag")),
      bindLabel: () => Promise.reject(new Error("Unrelated label")),
      usedPointCode: () => Promise.resolve(null),
    },
  });
  for (const isManual of [false, true]) {
    assert.deepEqual(
      await scanner.open({
        input: {
          isManual,
          value: isManual ? pins.device.code : `wbf:1:release-device:${pins.device.id}`,
        },
        eventId: null,
        isCurrent: () => true,
      }),
      {
        route: {
          name: "releaseCapture",
          taskId: null,
          deviceId: pins.device.id,
          manualCapture: isManual,
        },
      },
    );
  }
  assert.equal((await fixture.db.query("SELECT id FROM outbox_event")).length, 0);
  assert.equal((await fixture.db.query("SELECT id FROM release_draft")).length, 0);
  await fixture.bundle.clearSessionData();
  assert.deepEqual(
    await scanner.resolve({ value: `wbf:1:release-device:${pins.device.id}`, isManual: false }),
    { error: "unavailable" },
  );
});

function sampleScanner(admit: Parameters<typeof sampleScannerRoute>[1]["admit"]) {
  return new ScannerService({
    sample: (input, current) =>
      sampleScannerRoute(input, { admit, isBurned: () => Promise.resolve(false) }, current),
    read: () => () => Promise.reject(new Error("Sample QR borrowed ovitrap authority")),
    resources: () => Promise.reject(new Error("Sample QR manufactured a downloaded resource")),
    bag: () => Promise.reject(new Error("Sample QR bound a bag")),
    ovitrap: {
      draftBuffer: new OvitrapDraftBuffer(),
      update: () => Promise.reject(new Error("Unrelated draft write")),
      startCheck: () => Promise.reject(new Error("Unrelated ovitrap")),
      enterBag: () => Promise.reject(new Error("Unrelated bag")),
      bindLabel: () => Promise.reject(new Error("Unrelated label")),
      usedPointCode: () => Promise.resolve(null),
    },
  });
}

void test("M10 sample QR is only an identity candidate admitted by its current capture reader", async () => {
  const sampleId = id(139);
  let allowed = true;
  const seen: string[] = [];
  const scanner = sampleScanner((candidate) => {
    seen.push(candidate);
    return Promise.resolve(allowed);
  });
  const input = { value: "wbf:1:sample:" + sampleId, isManual: false };
  const open = { input, eventId: id(140), isCurrent: () => true };
  assert.deepEqual(await scanner.open(open), {
    route: { name: "sampleCapture", sampleId, sourceRef: null, manualCapture: false },
  });
  allowed = false;
  assert.deepEqual(await scanner.open(open), { error: "unavailable" });
  assert.deepEqual(
    await scanner.open({ ...open, input: { ...input, expected: "release-device" } }),
    { error: "kind" },
  );
  assert.deepEqual(seen, [sampleId, sampleId]);
  assert.equal(
    await sampleScannerRoute(
      { ...input, isManual: true },
      { admit: () => Promise.resolve(true), isBurned: () => Promise.resolve(false) },
      () => true,
    ),
    null,
  );
});

void test("M10 sample QR cannot navigate after its admission lease changes", async () => {
  let entered!: () => void;
  let release!: (allowed: boolean) => void;
  const admitted = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const answer = new Promise<boolean>((resolve) => {
    release = resolve;
  });
  let current = true;
  const scanner = sampleScanner(() => {
    entered();
    return answer;
  });
  const pending = scanner.open({
    input: { value: "wbf:1:sample:" + id(139), isManual: false },
    eventId: null,
    isCurrent: () => current,
  });
  await admitted;
  current = false;
  release(true);
  assert.deepEqual(await pending, { error: "unavailable" });
});
