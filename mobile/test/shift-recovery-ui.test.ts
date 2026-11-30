import assert from "node:assert/strict";
import { test } from "node:test";
import { componentHarness } from "./support/m-09-render.ts";
import { createTranslate } from "../src/i18n/translate.ts";

function recoveryModel(odometer = "11999", isBusy = false) {
  return {
    state: {
      draft: null,
      opening: null,
      recoveryShift: {
        shift_id: "33333333-3333-4333-8333-333333333333",
        code: "JOR-0003",
        motorcycle_code: "M-03",
        opened_at_device: "2026-01-14T12:00:00Z",
        current_start_km: 12000,
      },
      recoveryInput: { odometer, note: "Retained note" },
      gate: "recover",
    },
    errorKey: null,
    isBusy,
    editRecovery: () => undefined,
    recover: () => Promise.resolve(true),
  };
}
function recoveryRenderer(locale: "es-MX" | "en", scheme: "light" | "dark") {
  return componentHarness({
    locale,
    scheme,
    fontScale: 1.3,
    stubs: {
      "use-organization-time-zone.ts": { useOrganizationTimeZone: () => "America/Mexico_City" },
    },
  });
}
void test("recovery inputs are read-only while the ordinary close is saving", () => {
  const nodes = recoveryRenderer("es-MX", "light").render(
    "mobile/src/features/shift-open/RecoveryFields.tsx",
    "RecoveryFields",
    { model: recoveryModel("12000", true) },
  );
  const inputs = nodes.filter((node) => node.type === "TextInput");
  assert.equal(inputs.length, 2);
  assert.ok(inputs.every((node) => node.props.editable === false));
  assert.ok(
    inputs.every((node) => (node.props.accessibilityState as { disabled: boolean }).disabled),
  );
});
void test("recovery displays opening kilometers and blocks decreased closing kilometers in both locales and themes", () => {
  for (const [locale, scheme] of [
    ["es-MX", "light"],
    ["es-MX", "dark"],
    ["en", "light"],
    ["en", "dark"],
  ] as const) {
    const renderer = recoveryRenderer(locale, scheme);
    const t = createTranslate(locale);
    for (const odometer of ["11999", "12000"]) {
      const nodes = renderer.render(
        "mobile/src/features/shift-open/RecoveryShiftScreen.tsx",
        "RecoveryShiftScreen",
        { model: recoveryModel(odometer) },
      );
      const text = nodes.filter((node) => node.type === "Text").map((node) => node.props.children);
      assert.ok(text.includes(t("field.open.recoveryStart", { km: 12000 })));
      const button = nodes.find(
        (node) => node.props.accessibilityLabel === t("field.open.recoveryContinue"),
      );
      assert.ok(button);
      assert.equal(button.props.disabled, odometer === "11999");
      assert.equal(text.includes(t("field.open.recoveryOdometerLow")), odometer === "11999");
    }
  }
});
void test("a downloaded different shift takes precedence over the retained local opening screen", () => {
  const model = recoveryModel("12000");
  const renderer = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1.3,
    stubs: {
      "use-m-04.ts": {
        useM04: () => ({ ...model, state: { ...model.state, opening: { status: "sent" } } }),
      },
      "RecoveryShiftScreen.tsx": { RecoveryShiftScreen: () => ({ type: "Recovery", props: {} }) },
      "P7Screen.tsx": { P7Screen: () => ({ type: "Opened", props: {} }) },
    },
  });
  const nodes = renderer.render(
    "mobile/src/features/shift-open/OpenShiftScreen.tsx",
    "OpenShiftScreen",
    {},
  );
  assert.ok(nodes.some((node) => node.type === "Recovery"));
  assert.ok(nodes.every((node) => node.type !== "Opened"));
});
