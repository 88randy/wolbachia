import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { it } from "node:test";

import { AuthController } from "../src/auth/auth-controller.ts";
import { loginNotice } from "../src/screens/auth/auth-notice-presentation.ts";
import { createStores, FIXED_NOW } from "./support/factories.ts";
import { makeCredentials } from "./support/auth-fakes.ts";

async function harness() {
  const stores = await createStores();
  const secrets = await makeCredentials();
  const create = () =>
    new AuthController({
      ...stores,
      credentials: secrets.credentials,
      login: () => Promise.reject(new Error("no login here")),
      fetchRules: () => Promise.reject(new Error("offline")),
      randomBytes,
      now: () => FIXED_NOW.getTime(),
    });
  const auth = create();
  await auth.load();
  return { auth, create, credentials: secrets.credentials };
}

void it("a voluntary sign-out shows one notice that says so, and it survives a restart", async () => {
  const h = await harness();
  await h.auth.markVoluntaryEnd(h.credentials.getSnapshot().sessionId);
  await h.auth.endSession();
  assert.equal(h.auth.getSnapshot().notice?.key, "mobile.login.signedOut");
  assert.equal(loginNotice(h.auth.getSnapshot(), null)?.key, "mobile.login.signedOut");

  const restarted = h.create();
  await restarted.load();
  assert.equal(restarted.getSnapshot().notice?.key, "mobile.login.signedOut");
});

void it("an end nobody asked for keeps the security text", async () => {
  const h = await harness();
  await h.auth.endSession();
  assert.equal(h.auth.getSnapshot().notice?.key, "mobile.login.sessionEnded");
});
