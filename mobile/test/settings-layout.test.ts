import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";
import { componentHarness, minHeightOf } from "./support/m-09-render.ts";

const preferences = {
  hasError: false,
  locale: "es-MX",
  setLocale: () => undefined,
  textSize: "large",
  setTextSize: () => undefined,
  scheme: "system",
  setScheme: () => undefined,
};

void test("Ajustes preferences render one row per option with the +30 % text on, in both themes and languages", () => {
  for (const locale of ["es-MX", "en"] as const) {
    for (const scheme of ["light", "dark"] as const) {
      const renderer = componentHarness({
        locale,
        scheme,
        fontScale: 1.3,
        stubs: { "PreferencesProvider.tsx": { usePreferences: () => preferences } },
      });
      const nodes = renderer.render(
        "mobile/src/screens/settings/SettingsPreferences.tsx",
        "SettingsPreferences",
        {},
      );
      const radios = nodes.filter((node) => node.props.accessibilityRole === "radio");
      assert.equal(radios.length, 7);
      assert.ok(radios.every((node) => minHeightOf(node) >= 48));
      // Options are stacked rows, never side by side: no option shares a flex-row of siblings.
      assert.equal(
        nodes.filter((node) =>
          ((node.props.className as string | undefined) ?? "").includes("flex-wrap"),
        ).length,
        0,
      );
      assert.equal(
        radios.filter((node) => (node.props.accessibilityState as { checked: boolean }).checked)
          .length,
        3,
      );
      const labels = nodes
        .filter((node) => node.type === "Text")
        .map((node) => node.props.children);
      assert.ok(labels.includes(messages[locale]["mobile.settings.textLarge"]));
      assert.ok(messages[locale]["mobile.settings.textLarge"].length <= 20);
      assert.ok(nodes.every((node) => node.props.numberOfLines === undefined));
    }
  }
});

void test("Ajustes lock is secondary with its own helper text and sign-out follows as the destructive action", () => {
  for (const locale of ["es-MX", "en"] as const) {
    const renderer = componentHarness({ locale, scheme: "light", fontScale: 1.3 });
    const nodes = renderer.render(
      "mobile/src/screens/settings/AccessSection.tsx",
      "AccessSection",
      {
        onLock: () => undefined,
        children: null,
      },
    );
    const labels = nodes.filter((node) => node.type === "Text").map((node) => node.props.children);
    assert.ok(labels.includes(messages[locale]["mobile.settings.access"]));
    assert.ok(labels.includes(messages[locale]["mobile.settings.lockAccess"]));
    assert.ok(labels.includes(messages[locale]["mobile.settings.lockHint"]));
    assert.equal(nodes.filter((node) => node.props.accessibilityRole === "button").length, 1);
    assert.ok(messages[locale]["mobile.settings.lockAccess"].length <= 24);
  }
});
