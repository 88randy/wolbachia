import assert from "node:assert/strict";
import { it } from "node:test";
import { messages } from "@wolbachia/i18n";

import { describeDraft } from "../src/features/unfinished-drafts/describe-draft.ts";
import { UnfinishedDraftsService } from "../src/features/unfinished-drafts/service.ts";
import { ReleaseStore } from "../src/features/releases/store.ts";
import { SampleStore } from "../src/features/samples/store.ts";
import { sampleScannerRoute } from "../src/features/scanner/sample-route.ts";
import { componentHarness } from "./support/m-09-render.ts";
import { createStores, makeEnvelope } from "./support/factories.ts";
import { releaseDraft } from "./support/release-fixtures.ts";
import { sampleDraft } from "./support/sample-fixtures.ts";

async function setup() {
  const stores = await createStores();
  const service = new UnfinishedDraftsService({
    db: stores.db,
    discardOvitrap: () => Promise.resolve(),
  });
  return { ...stores, service, samples: new SampleStore(stores.db) };
}

const count = async (db: Awaited<ReturnType<typeof createStores>>["db"], table: string) =>
  (await db.query(`SELECT COUNT(*) AS n FROM ${table}`))[0]?.n;

void it("discarding a sample draft burns its sample id and deletes nothing else", async () => {
  const h = await setup();
  const sample = sampleDraft();
  const release = releaseDraft();
  await h.outbox.enqueue(makeEnvelope());
  await h.samples.begin(sample, [{ sql: "SELECT 1" }]);
  await new ReleaseStore(h.db).begin(release, [{ sql: "SELECT 1" }]);
  assert.equal(await h.samples.isBurned(sample.sampleId), false);
  await h.service.discard("sample", sample.eventId);
  assert.equal(await count(h.db, "sample_draft"), 0);
  assert.equal(await count(h.db, "release_draft"), 1);
  assert.equal(await count(h.db, "outbox_event"), 1);
  const burned = await h.db.query("SELECT sample_id, draft_event_id FROM sample_id_burned");
  assert.equal(burned.length, 1);
  const [row] = burned;
  assert.ok(row);
  assert.equal(row.sample_id, sample.sampleId);
  assert.equal(row.draft_event_id, sample.eventId);
  assert.equal(await h.samples.isBurned(sample.sampleId.toUpperCase()), true);
});

void it("a burned id can never become a draft again and the tombstone is permanent", async () => {
  const h = await setup();
  const sample = sampleDraft();
  await h.samples.begin(sample, [{ sql: "SELECT 1" }]);
  await h.service.discard("sample", sample.eventId);
  const again = sampleDraft({ eventId: "99999999-9999-4999-8999-999999999999" });
  await assert.rejects(() => h.samples.begin(again, [{ sql: "SELECT 1" }]));
  await assert.rejects(async () => h.db.query("DELETE FROM sample_id_burned"));
  await assert.rejects(async () => h.db.query("UPDATE sample_id_burned SET burned_at='x'"));
  assert.equal(await count(h.db, "sample_draft"), 0);
});

void it("scanning a burned sample id is refused with its own message", async () => {
  const h = await setup();
  const sample = sampleDraft();
  await h.samples.begin(sample, [{ sql: "SELECT 1" }]);
  await h.service.discard("sample", sample.eventId);
  let admitted = 0;
  const samples = {
    admit: () => {
      admitted += 1;
      return Promise.resolve(true);
    },
    isBurned: (id: string) => h.samples.isBurned(id),
  };
  const result = await sampleScannerRoute(
    { value: `wbf:1:sample:${sample.sampleId}`, isManual: false },
    samples,
    () => true,
  );
  assert.deepEqual(result, { error: "sampleBurned" });
  assert.equal(admitted, 0);
  assert.ok(messages["es-MX"]["field.scan.sampleBurned"].length > 0);
  assert.ok(messages.en["field.scan.sampleBurned"].length > 0);
});

void it("the frasco warning shows only for a sample id that came from a scanned label", () => {
  const raw = (isIdScanned?: boolean) => JSON.stringify({ eventId: "e", isIdScanned });
  assert.equal(describeDraft("sample", raw(true), false).hasLabelWarning, true);
  assert.equal(describeDraft("sample", raw(false), false).hasLabelWarning, false);
  assert.equal(describeDraft("fuel", raw(true), false).hasLabelWarning, false);
  for (const locale of ["es-MX", "en"] as const) {
    for (const isScanned of [true, false]) {
      const renderer = componentHarness({ locale, scheme: "light", fontScale: 1.3 });
      const nodes = renderer.render(
        "mobile/src/features/unfinished-drafts/DraftRow.tsx",
        "DraftRow",
        {
          draft: describeDraft("sample", raw(isScanned), false),
          startedText: null,
          isConfirming: true,
          isBusy: false,
          onContinue: () => undefined,
          onAskDiscard: () => undefined,
          onCancelDiscard: () => undefined,
          onConfirmDiscard: () => undefined,
        },
      );
      const text = nodes
        .filter((node) => node.type === "Text")
        .map((node) => String(node.props.children))
        .join(" ");
      const warning = messages[locale]["mobile.drafts.discardLabelWarning"];
      assert.equal(text.includes(warning), isScanned);
      assert.ok(text.includes(messages[locale]["mobile.drafts.discardBody"]));
    }
  }
  assert.equal(
    messages["es-MX"]["mobile.drafts.discardLabelWarning"],
    "Si este frasco ya tiene muestra, no lo envíes al laboratorio; sepáralo y avisa a tu supervisor.",
  );
});
