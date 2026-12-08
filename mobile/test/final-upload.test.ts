import assert from "node:assert/strict";
import { it } from "node:test";

import { createMobileApiClient } from "../src/api/create-api-client.ts";
import { finalUploadStatus } from "../src/auth/final-upload-status.ts";
import { SessionRequests } from "../src/auth/session-requests.ts";
import { SyncEngine } from "../src/sync/sync-engine.ts";
import { createSyncTransport } from "../src/sync/sync-transport.ts";
import { createStores, makeEnvelope, FIXED_DEVICE_ID, FIXED_NOW } from "./support/factories.ts";
import { deferred, makeCredentials } from "./support/auth-fakes.ts";
import { accepted, answer } from "./support/scripted-transport.ts";

/** An ended session with unsent records and a fetch the test answers one call at a time. */
async function harness(eventCount: number) {
  const stores = await createStores();
  const { credentials } = await makeCredentials();
  const events = Array.from({ length: eventCount }, () => makeEnvelope());
  for (const event of events) await stores.outbox.enqueue(event);
  await credentials.markEnded(credentials.getSnapshot().sessionId);
  let isOnline = true;
  const calls: { readonly reply: (response: Response | Error) => void }[] = [];
  const called = new Map<number, ReturnType<typeof deferred<undefined>>>();
  const waitFor = (index: number) => {
    const existing = called.get(index) ?? deferred<undefined>();
    called.set(index, existing);
    return existing;
  };
  const requests = new SessionRequests({
    credentials,
    isOnline: () => isOnline,
    endSession: () => Promise.resolve(),
    refresh: () => Promise.reject(new Error("An ended session never refreshes.")),
  });
  const client = createMobileApiClient({
    baseUrl: credentials.getOrigin() ?? "",
    tokens: credentials,
    fetch: () => {
      const reply = deferred<Response>();
      calls.push({
        reply: (value) => {
          if (value instanceof Error) reply.reject(value);
          else reply.resolve(value);
        },
      });
      waitFor(calls.length - 1).resolve(undefined);
      return reply.promise;
    },
  });
  const retries: (() => void)[] = [];
  const engine = new SyncEngine({
    pass: {
      ...stores,
      deviceId: FIXED_DEVICE_ID,
      now: () => FIXED_NOW,
      transport: createSyncTransport(client, requests),
    },
    hasSession: credentials.hasSyncSession,
    hasPendingFinalUpload: credentials.hasPendingFinalUpload,
    hasServer: () => true,
    random: () => 0,
    schedule: (callback) => {
      retries.push(callback);
      return () => undefined;
    },
    report: (error) => {
      throw error;
    },
  });
  return {
    credentials,
    engine,
    events,
    outbox: stores.outbox,
    calls,
    nthCall: (index: number) => waitFor(index).promise,
    retries,
    setOnline: (value: boolean) => {
      isOnline = value;
      engine.setOnline(value);
    },
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
function acceptedBody(ids: readonly string[]) {
  const result = answer(ids.map(accepted));
  assert.ok(result.ok);
  return result.response;
}

void it("offline then online: the wait shows no signal, sends by itself and releases the login", async () => {
  const h = await harness(1);
  h.setOnline(false);
  await h.engine.start();
  assert.equal(h.credentials.hasSyncSession(), true);
  assert.equal(h.calls.length, 0, "nothing is attempted offline");
  assert.deepEqual(
    {
      state: finalUploadStatus(h.engine.getSnapshot()).state,
      left: finalUploadStatus(h.engine.getSnapshot()).left,
    },
    { state: "noSignal", left: 1 },
  );

  h.setOnline(true);
  await h.nthCall(0);
  const sending = finalUploadStatus(h.engine.getSnapshot());
  assert.equal(sending.state, "sending");
  assert.equal(sending.lastAttemptAt, FIXED_NOW.toISOString());
  assert.equal(h.credentials.hasSyncSession(), true, "the login stays closed while it sends");

  h.calls[0]?.reply(json(200, acceptedBody(h.events.map((event) => event.id))));
  await h.engine.requestSync();
  assert.equal(h.credentials.hasSyncSession(), false, "login opens by itself once it is sent");
  assert.equal(finalUploadStatus(h.engine.getSnapshot()).left, 0);
});

void it("a server rejection parks the batch on the phone and still releases the login", async () => {
  const h = await harness(1);
  h.setOnline(true);
  const first = h.engine.start();
  await h.nthCall(0);
  h.calls[0]?.reply(json(400, { code: "validation_error", detail: "bad", fields: {} }));
  await h.nthCall(1);
  assert.equal(h.credentials.hasSyncSession(), true, "still waiting for the confirming pull");
  h.calls[1]?.reply(json(200, acceptedBody([])));
  await first;
  assert.equal(h.credentials.hasSyncSession(), false, "a refused batch never blocks login forever");
  const status = finalUploadStatus(h.engine.getSnapshot());
  assert.equal(status.parked, 1, "the record stays on the phone for review");
  assert.equal(status.left, 0);
  assert.equal((await h.outbox.countByStatus()).error, 1);
});

void it("a failed attempt shows retrying and the count follows each delivery", async () => {
  const h = await harness(2);
  h.setOnline(true);
  const first = h.engine.start();
  await h.nthCall(0);
  h.calls[0]?.reply(new TypeError("Network request failed"));
  await first;
  const retrying = finalUploadStatus(h.engine.getSnapshot());
  assert.equal(retrying.state, "retrying");
  assert.equal(retrying.left, 2);
  assert.equal(h.retries.length, 1, "a bounded backoff retry is scheduled, never a silent hang");

  h.retries[0]?.();
  await h.nthCall(1);
  h.calls[1]?.reply(json(200, acceptedBody(h.events.map((event) => event.id))));
  await h.engine.requestSync();
  assert.equal(finalUploadStatus(h.engine.getSnapshot()).left, 0);
  assert.equal(h.credentials.hasSyncSession(), false);
});
