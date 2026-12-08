import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { it } from "node:test";

import { AuthController } from "../src/auth/auth-controller.ts";
import { SessionRequests } from "../src/auth/session-requests.ts";
import type { ApiAnswer } from "../src/auth/session-requests.ts";
import { SignOutService } from "../src/screens/settings/sign-out-service.ts";
import { makeCredentials } from "./support/auth-fakes.ts";
import { createStores, makeEnvelope, FIXED_NOW } from "./support/factories.ts";

async function harness(
  retry: (db: Awaited<ReturnType<typeof createStores>>["db"]) => Promise<void>,
) {
  const stores = await createStores();
  const { credentials } = await makeCredentials();
  const calls: string[] = [];
  const auth = new AuthController({
    ...stores,
    credentials,
    login: () => Promise.reject(new Error("unused")),
    fetchRules: () => Promise.reject(new Error("unused")),
    randomBytes: (length) => randomBytes(length),
    now: () => FIXED_NOW.getTime(),
    clearSessionData: () => Promise.resolve(),
  });
  await auth.load();
  const requests = new SessionRequests({
    credentials,
    isOnline: () => true,
    endSession: (hasFinalReceipt) => auth.endSession(hasFinalReceipt),
    refresh: () => Promise.reject(new Error("unused")),
  });
  const service = new SignOutService({
    db: stores.db,
    credentials,
    isShiftOpen: () => Promise.resolve(false),
    sync: {
      retryNow: async () => {
        calls.push("retryNow");
        await retry(stores.db);
      },
    },
    logout: () => {
      calls.push("logout");
      return requests.run((): Promise<ApiAnswer> =>
        Promise.resolve({ response: new Response(null, { status: 204 }) }),
      );
    },
    end: (sessionId) => {
      calls.push("end");
      return requests.end(sessionId);
    },
  });
  return { ...stores, credentials, service, calls };
}

void it("parked events are retried before the pending work is counted", async () => {
  // The engine's retryNow puts parked events back and the pass sends them.
  const h = await harness((db) =>
    db
      .query("UPDATE outbox_event SET local_status='sent' WHERE local_status='error'")
      .then(() => undefined),
  );
  await h.outbox.enqueue(makeEnvelope());
  await h.db.query("UPDATE outbox_event SET local_status='error'");
  assert.deepEqual(await h.service.signOut(), { status: "done" });
  assert.deepEqual(h.calls, ["retryNow", "logout", "end"]);
});

void it("a parked event that stays parked blocks the sign-out as a record to send", async () => {
  const h = await harness(() => Promise.resolve());
  await h.outbox.enqueue(makeEnvelope());
  await h.db.query("UPDATE outbox_event SET local_status='error'");
  assert.deepEqual(await h.service.signOut(), {
    status: "pending",
    pending: { events: 1, files: 0, drafts: 0 },
  });
  assert.deepEqual(h.calls, ["retryNow"]);
});

void it("the block counts records, files and drafts apart", async () => {
  const h = await harness(() => Promise.resolve());
  await h.outbox.enqueue(makeEnvelope());
  await h.db.runAtomically([
    { sql: "INSERT INTO attachment_file(id,owner_key,draft_id) VALUES('file','owner','draft-1')" },
    {
      sql: "INSERT INTO fuel_draft(id,owner_key,draft) VALUES('f1','owner',?)",
      params: [
        JSON.stringify({ eventId: "f1", shiftId: "s", motorcycleCode: "M-1", currency: "MXN" }),
      ],
    },
  ]);
  assert.deepEqual(await h.service.signOut(), {
    status: "pending",
    pending: { events: 1, files: 1, drafts: 1 },
  });
  assert.equal(h.credentials.isSessionActive(), true);
  assert.deepEqual(await h.service.pendingWork(), { events: 1, files: 1, drafts: 1 });
});
