import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";

import { componentHarness } from "./support/m-09-render.ts";

const PATH = "mobile/src/screens/settings/SignOutSheet.tsx";

function textsOf(props: { unsent: number; isOnline: boolean }, locale: "es-MX" | "en") {
  const nodes = componentHarness({ locale, scheme: "light", fontScale: 1 }).render(
    PATH,
    "SignOutSheet",
    {
      isOpen: true,
      isBusy: false,
      onConfirm: () => undefined,
      onCancel: () => undefined,
      facts: props,
    },
  );
  return nodes.filter((node) => node.type === "Text").map((node) => String(node.props.children));
}

void test("the sign-out sheet says how many records are unsent and what offline means", () => {
  for (const locale of ["es-MX", "en"] as const) {
    const m = messages[locale];
    const online = textsOf({ unsent: 3, isOnline: true }, locale);
    assert.ok(online.includes(m["mobile.settings.signOutUnsent"].replace("{count}", "3")));
    assert.ok(!online.includes(m["mobile.settings.signOutOffline"]));

    const one = textsOf({ unsent: 1, isOnline: true }, locale);
    assert.ok(one.includes(m["mobile.settings.signOutUnsentOne"]));

    const offlineUnsent = textsOf({ unsent: 2, isOnline: false }, locale);
    assert.ok(offlineUnsent.includes(m["mobile.settings.signOutOfflineUnsent"]));

    const offlineNone = textsOf({ unsent: 0, isOnline: false }, locale);
    assert.ok(offlineNone.includes(m["mobile.settings.signOutOffline"]));
    assert.ok(!offlineNone.some((text) => text.includes("{count}")));
  }
});
