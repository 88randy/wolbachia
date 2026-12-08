import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { it } from "node:test";

import { AuthController } from "../src/auth/auth-controller.ts";
import { SessionRequests } from "../src/auth/session-requests.ts";
import type { ApiAnswer } from "../src/auth/session-requests.ts";
import { SignOutService } from "../src/screens/settings/sign-out-service.ts";
import { deferred, makeCredentials } from "./support/auth-fakes.ts";
import { createStores, makeEnvelope, FIXED_NOW } from "./support/factories.ts";

const ok = (): ApiAnswer => ({ response: new Response(null, { status: 204 }) });
const revoked = (): ApiAnswer => ({
  response: new Response(null, { status: 401 }),
  error: { code: "session_revoked", detail: "" },
});

async function harness(options: { isShiftOpen?: boolean; sync?: () => Promise<void> } = {}) {
  const stores = await createStores();
  const { credentials } = await makeCredentials();
  const calls: string[] = [];
  let clears = 0;
  const auth = new AuthController({
    ...stores,
    credentials,
    login: () => Promise.reject(new Error("unused")),
    fetchRules: () => Promise.reject(new Error("unused")),
    randomBytes: (length) => randomBytes(length),
    now: () => FIXED_NOW.getTime(),
    clearSessionData: () => {
      clears += 1;
      return Promise.resolve();
    },
  });
  await auth.load();
  const requests: SessionRequests = new SessionRequests({
    credentials,
    isOnline: () => true,
    endSession: (hasFinalReceipt) => auth.endSession(hasFinalReceipt),
    refresh: () => Promise.reject(new Error("unused")),
  });
  const logoutAnswer = { current: (): Promise<ApiAnswer> => Promise.resolve(ok()) };
  const service = new SignOutService({
    db: stores.db,
    credentials,
    isShiftOpen: () => Promise.resolve(options.isShiftOpen ?? false),
    sync: {
      retryNow: () => {
        calls.push("sync");
        return options.sync?.() ?? Promise.resolve();
      },
    },
    logout: () => {
      calls.push("logout");
      return requests.run(() => logoutAnswer.current());
    },
    end: (sessionId) => {
      calls.push("end");
      return requests.end(sessionId);
    },
  });
  return { ...stores, credentials, requests, service, calls, logoutAnswer, clears: () => clears };
}

void it("sign-out is refused while a shift is open, before any sync or logout", async () => {
  const h = await harness({ isShiftOpen: true });
  assert.deepEqual(await h.service.signOut(), { status: "shiftOpen" });
  assert.deepEqual(h.calls, []);
  assert.equal(h.credentials.isSessionActive(), true);
});

void it("sign-out is refused with the pending work by kind when work is still pending after the retry", async () => {
  const h = await harness();
  await h.outbox.enqueue(makeEnvelope());
  assert.deepEqual(await h.service.signOut(), {
    status: "pending",
    pending: { events: 1, files: 0, drafts: 0 },
  });
  assert.deepEqual(h.calls, ["sync"]);
  assert.equal(h.credentials.isSessionActive(), true);
  assert.equal(h.clears(), 0);
  assert.equal((await h.db.query("SELECT id FROM outbox_event")).length, 1);
});

void it("happy path syncs, calls logout, then ends the session once and clears session data", async () => {
  const h = await harness();
  assert.deepEqual(await h.service.signOut(), { status: "done" });
  assert.deepEqual(h.calls, ["sync", "logout", "end"]);
  assert.equal(h.credentials.getSnapshot().status, "ended");
  assert.equal(h.clears(), 1);
});

void it("a failed logout request still ends the local session once nothing is pending", async () => {
  const h = await harness();
  h.logoutAnswer.current = () => Promise.reject(new Error("offline"));
  assert.deepEqual(await h.service.signOut(), { status: "done" });
  assert.equal(h.credentials.getSnapshot().status, "ended");
  assert.equal(h.clears(), 1);
});

void it("a double tap starts one sign-out and both callers get its result", async () => {
  const h = await harness();
  const gate = deferred<ApiAnswer>();
  h.logoutAnswer.current = () => gate.promise;
  const first = h.service.signOut();
  const second = h.service.signOut();
  assert.equal(first, second);
  await h.credentials.whenSettled();
  gate.resolve(ok());
  assert.deepEqual(await first, { status: "done" });
  assert.equal(h.calls.filter((call) => call === "sync").length, 1);
  assert.equal(h.calls.filter((call) => call === "logout").length, 1);
  assert.equal(h.clears(), 1);
});

void it("a revocation answered to the logout request ends the session once, not twice", async () => {
  const h = await harness();
  h.logoutAnswer.current = () => Promise.resolve(revoked());
  assert.deepEqual(await h.service.signOut(), { status: "done" });
  assert.deepEqual(h.calls, ["sync", "logout"]);
  assert.equal(h.credentials.getSnapshot().status, "ended");
  assert.equal(h.clears(), 1);
});

void it("a revocation arriving during the sync pass leaves one consistent end and no second clear", async () => {
  const gate = deferred<undefined>();
  const h = await harness({ sync: () => gate.promise });
  const attempt = h.service.signOut();
  await h.requests.end(h.credentials.getSnapshot().sessionId);
  gate.resolve(undefined);
  assert.deepEqual(await attempt, { status: "done" });
  assert.deepEqual(h.calls, ["sync", "logout"]);
  assert.equal(h.credentials.getSnapshot().status, "ended");
  assert.equal(h.clears(), 1);
});
