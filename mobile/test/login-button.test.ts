import assert from "node:assert/strict";
import { test } from "node:test";

import { loginButtonState } from "../src/auth/login-button.ts";

const IDLE = {
  isOnline: true,
  isBusy: false,
  isCleanupRetry: false,
  isFinalUploadPending: false,
  hasCredentials: true,
};

void test("a final upload that waits for signal is never a 'Saving' spinner", () => {
  const offline = loginButtonState({ ...IDLE, isOnline: false, isFinalUploadPending: true });
  assert.equal(offline.isLoading, false);
  assert.equal(offline.disabled, true);
  assert.equal(offline.labelKey, "mobile.login.sendingLast");
  assert.equal(offline.hintKey, "mobile.login.sendingLastOffline");
  const online = loginButtonState({ ...IDLE, isFinalUploadPending: true });
  assert.equal(online.isLoading, false);
  assert.equal(online.hintKey, "mobile.login.sendingLastHint");
});

void test("the spinner belongs to the user's own running action only", () => {
  assert.equal(loginButtonState({ ...IDLE, isBusy: true }).isLoading, true);
  assert.equal(loginButtonState(IDLE).isLoading, false);
  assert.equal(loginButtonState({ ...IDLE, hasCredentials: false }).disabled, true);
  assert.equal(
    loginButtonState({ ...IDLE, isOnline: false }).labelKey,
    "mobile.login.waitingSignal",
  );
});

void test("a failed cleanup keeps its Retry button enabled even with a final upload pending", () => {
  const retry = loginButtonState({ ...IDLE, isCleanupRetry: true, isFinalUploadPending: true });
  assert.equal(retry.labelKey, "common.actions.retry");
  assert.equal(retry.disabled, false);
});
