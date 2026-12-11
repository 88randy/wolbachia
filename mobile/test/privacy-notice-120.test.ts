import assert from "node:assert/strict";
import { test } from "node:test";

import { messages } from "@wolbachia/i18n";
import { KvStore } from "../src/db/kv-store.ts";
import {
  consentsOf,
  isAcknowledgmentRequired,
  pickNotice,
} from "../src/features/privacy-notice/domain.ts";
import {
  PRIVACY_ACK_PREFIX,
  PRIVACY_NOTICE_PREFIX,
  clearPrivacyNoticeProjection,
  parseStoredRows,
  privacyNoticeBundleStatements,
} from "../src/features/privacy-notice/projection-state.ts";
import { PrivacyNoticeService } from "../src/features/privacy-notice/service.ts";
import { OutboxRepository } from "../src/outbox/outbox-repository.ts";
import { createTestDatabase } from "./support/sqlite-executor.ts";

const ES = { version: "v1", locale: "es-MX", body: "Aviso", purposes: ["analytics"] };
const EN = { ...ES, locale: "en", body: "Notice" };
const OWNER = { userId: "u1", organizationId: "o1", deviceId: "d1" };
const IDENTITY = { owner: OWNER, sessionId: "s1" };

async function setup(now = new Date("2026-12-11T10:00:00Z")) {
  const db = await createTestDatabase();
  const kv = new KvStore(db);
  const outbox = new OutboxRepository(db, () => now);
  let counter = 0;
  const service = new PrivacyNoticeService({
    kv,
    engine: { enqueue: (event, extra) => outbox.enqueue(event, extra, {}) },
    current: () => IDENTITY as never,
    uuid: () => `00000000-0000-4000-8000-00000000000${String(++counter)}`,
    now: () => now,
  });
  const download = (rows: unknown[]) =>
    db.runAtomically([...privacyNoticeBundleStatements({ privacy_notice: rows })]);
  return { db, kv, service, download };
}

void test("the bootstrap section stores one row per locale and an empty one clears them", async () => {
  const { db, kv, download } = await setup();
  await download([ES, EN, { version: "", locale: "en", body: "x", purposes: [] }]);
  const rows = parseStoredRows(await kv.valuesWithPrefix(PRIVACY_NOTICE_PREFIX));
  assert.deepEqual(rows.map((row) => row.locale).sort(), ["en", "es-MX"]);
  // An older server without the section leaves what is stored.
  assert.deepEqual(privacyNoticeBundleStatements({}), []);
  await db.runAtomically([...privacyNoticeBundleStatements({})]);
  assert.equal((await kv.valuesWithPrefix(PRIVACY_NOTICE_PREFIX)).length, 2);
  await download([]);
  assert.equal((await kv.valuesWithPrefix(PRIVACY_NOTICE_PREFIX)).length, 0);
  assert.match(clearPrivacyNoticeProjection.sql, /DELETE FROM kv/);
});

void test("the person's language is used, falling back to es-MX", () => {
  assert.equal(pickNotice([ES, EN], "en")?.body, "Notice");
  assert.equal(pickNotice([ES], "en")?.body, "Aviso");
  assert.equal(pickNotice([], "en"), null);
});

void test("required the first time, not after an acknowledgment, again on a new version", () => {
  const first = { notice: ES, localVersion: null, server: null };
  assert.equal(isAcknowledgmentRequired(first), true);
  assert.equal(isAcknowledgmentRequired({ ...first, localVersion: "v1" }), false);
  assert.equal(
    isAcknowledgmentRequired({ ...first, localVersion: "v1", notice: { ...ES, version: "v2" } }),
    true,
  );
  // The sign-in answer already says it was acknowledged (for example on the web).
  assert.equal(
    isAcknowledgmentRequired({ ...first, server: { version: "v1", acknowledged: true } }),
    false,
  );
  assert.equal(
    isAcknowledgmentRequired({ ...first, server: { version: "v0", acknowledged: true } }),
    true,
  );
  assert.equal(
    isAcknowledgmentRequired({ ...first, server: { version: "v1", acknowledged: false } }),
    true,
  );
  assert.equal(isAcknowledgmentRequired({ ...first, notice: null }), false);
});

void test("offline: the acknowledgment is one outbox event and unblocks the screen locally", async () => {
  const { db, service, download } = await setup();
  await download([ES]);
  assert.equal((await service.read("es-MX", null)).isRequired, true);
  await service.acknowledge(ES, new Set());
  const [row] = await db.query("SELECT id,type,local_status,payload FROM outbox_event");
  assert.ok(row);
  assert.equal(row.type, "privacy.notice_acknowledge");
  assert.equal(row.local_status, "pending");
  assert.deepEqual(JSON.parse(String(row.payload)), {
    version: "v1",
    locale: "es-MX",
    // A refused optional purpose is recorded as refused, and never blocked the acknowledgment.
    optional_purpose_consents: { analytics: false },
  });
  assert.equal((await service.read("es-MX", null)).isRequired, false);
  const [marker] = await db.query("SELECT value FROM kv WHERE key GLOB ?", [
    `${PRIVACY_ACK_PREFIX}*`,
  ]);
  assert.ok(marker);
  assert.equal(marker.value, "v1");
});

void test("a given optional purpose is recorded and a new version asks again", async () => {
  const { db, service, download } = await setup();
  await download([ES]);
  await service.acknowledge(ES, new Set(["analytics"]));
  const [row] = await db.query("SELECT payload FROM outbox_event");
  assert.ok(row);
  assert.deepEqual(
    (JSON.parse(String(row.payload)) as { optional_purpose_consents: unknown })
      .optional_purpose_consents,
    { analytics: true },
  );
  await download([{ ...ES, version: "v2" }]);
  const state = await service.read("es-MX", null);
  assert.equal(state.isRequired, true);
  assert.equal(state.notice?.version, "v2");
  assert.deepEqual(consentsOf(["a", "b"], new Set(["b"])), { a: false, b: true });
});

void test("every string of the screen exists in es-MX and en", () => {
  for (const locale of ["es-MX", "en"] as const)
    for (const key of [
      "title",
      "intro",
      "failed",
      "accept",
      "optionalTitle",
      "optionalHint",
    ] as const)
      assert.ok(messages[locale][`mobile.privacyNotice.${key}`]);
});
