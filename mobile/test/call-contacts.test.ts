import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { it } from "node:test";
import type { Schemas } from "@wolbachia/api-client";

import { AuthController } from "../src/auth/auth-controller.ts";
import { CALL_CONTACTS_KEY } from "../src/db/call-contacts.ts";
import { DayStore } from "../src/features/day/store.ts";
import { ShiftOpenStore } from "../src/features/shift-open/store.ts";
import { IncidentStore } from "../src/features/incidents/store.ts";
import { createStores, FIXED_NOW } from "./support/factories.ts";
import { deferred, loginResponse, makeCredentials } from "./support/auth-fakes.ts";

const ORG_A = "11111111-1111-4111-8111-aaaaaaaaaaaa";
const ORG_B = "22222222-2222-4222-8222-bbbbbbbbbbbb";
const NUMBER_A = "+525500000001";
const NUMBER_B = "+525500000002";

function rules(emergency: string | null, withContacts = true) {
  return {
    version: "v1",
    next_change_at: null,
    parameters: [],
    ...(withContacts ? { contacts: { work_phone: null, emergency_phone: emergency } } : {}),
  };
}

async function harness(fetches: (() => Promise<unknown>)[], organization: string | null) {
  const stores = await createStores();
  const secrets = await makeCredentials();
  await stores.kv.set(
    "session_profile",
    JSON.stringify({
      userId: "u1",
      username: "courier-test",
      firstName: "Test",
      organization: organization === null ? null : { id: organization },
      permissions: [],
    }),
  );
  let calls = 0;
  const auth = new AuthController({
    ...stores,
    credentials: secrets.credentials,
    login: () => {
      const login = loginResponse();
      return Promise.resolve({
        ok: true,
        origin: "https://example.invalid",
        login: {
          ...login,
          me: {
            ...login.me,
            organization: { id: ORG_B } as Schemas["Me"]["organization"],
          },
        },
      });
    },
    fetchRules: () => {
      const next = fetches[calls];
      calls += 1;
      return next === undefined ? Promise.reject(new Error("no more")) : next();
    },
    clearSessionData: () => new DayStore(stores.db).revoke(),
    randomBytes,
    now: () => FIXED_NOW.getTime(),
  });
  await auth.load();
  const emergency = async () => (await new IncidentStore(stores.db).contacts()).emergency;
  return { ...stores, ...secrets, auth, emergency, calls: () => calls };
}

function nextPublish(auth: AuthController) {
  const published = deferred<undefined>();
  const stop = auth.subscribe(() => {
    published.resolve(undefined);
  });
  return published.promise.finally(stop);
}

void it("retries a failed first rules fetch and keeps the number through sign-out", async () => {
  const first = deferred<unknown>();
  const h = await harness([() => first.promise, () => Promise.resolve(rules(NUMBER_A))], null);
  assert.equal(await h.emergency(), null);
  h.auth.setOnline(true);
  assert.equal(h.calls(), 1);
  const failed = nextPublish(h.auth);
  first.reject(new Error("tunnel down"));
  await failed;
  assert.equal(await h.emergency(), null);

  await h.auth.retryRules();
  assert.equal(h.calls(), 2);
  assert.equal(await h.emergency(), NUMBER_A);
  await h.auth.retryRules();
  assert.equal(h.calls(), 2, "rules already stored: no more fetches");

  await h.auth.endSession();
  assert.equal(await h.kv.get("shift_open_rules"), null);
  assert.equal(await h.emergency(), NUMBER_A);
});

void it("does not retry while offline", async () => {
  const h = await harness([() => Promise.resolve(rules(NUMBER_A))], null);
  await h.auth.retryRules();
  assert.equal(h.calls(), 0);
});

void it("another organization replaces the number; a rules answer without contacts keeps it", async () => {
  const first = deferred<unknown>();
  const h = await harness([() => first.promise, () => Promise.resolve(rules(NUMBER_B))], ORG_A);
  await h.kv.set(CALL_CONTACTS_KEY, JSON.stringify({ contacts: { emergency_phone: NUMBER_A } }));
  assert.equal(await h.emergency(), NUMBER_A);

  await h.auth.endSession();
  await h.credentials.finishEndedSession(h.credentials.getSnapshot().sessionId);
  h.auth.setOnline(true);
  await h.auth.login("courier-test", "a-long-enough-password");
  assert.equal(await h.emergency(), null, "the previous organization's number is gone at login");

  const failed = nextPublish(h.auth);
  first.reject(new Error("offline"));
  await failed;
  await h.auth.retryRules();
  assert.equal(await h.emergency(), NUMBER_B);

  // A later snapshot lacking `contacts` (e.g. shift rules) must not erase the line.
  await h.kv.set("auth_rules_snapshot", JSON.stringify(null));
  await new ShiftOpenStore(h.db).saveRules(rules(null, false));
  assert.equal(await h.emergency(), NUMBER_B);
});
