import assert from "node:assert/strict";
import { test } from "node:test";
import { componentHarness } from "./support/m-09-render.ts";
import { createTranslate } from "../src/i18n/translate.ts";
import type { HomeNextModel } from "../src/features/shift-open/use-home-next.ts";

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
void test("a retained local opening never exposes the downloaded shift recovery form", () => {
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
  assert.ok(nodes.some((node) => node.type === "Opened"));
  assert.ok(nodes.every((node) => node.type !== "Recovery" && node.type !== "TextInput"));
});

void test("Home names the server shift and only offers closing an unsent retained opening before recovery", () => {
  for (const [locale, scheme] of [
    ["es-MX", "light"],
    ["es-MX", "dark"],
    ["en", "light"],
    ["en", "dark"],
  ] as const) {
    const routes: string[] = [];
    const renderer = componentHarness({
      locale,
      scheme,
      fontScale: 1.3,
      stubs: {
        "use-organization-time-zone.ts": { useOrganizationTimeZone: () => "America/Mexico_City" },
        "NavigationProvider.tsx": {
          useNavigation: () => ({
            push: (route: { readonly name: string }) => routes.push(route.name),
          }),
        },
      },
    });
    const recovery = recoveryModel();
    const model = renderer.invoke(
      "mobile/src/features/shift-open/use-home-next.ts",
      "useHomeNext",
      {
        ...recovery,
        state: { ...recovery.state, opening: { status: "sending" } },
        run: () => {
          throw new Error("A blocked shift must not attempt recovery or a draft write");
        },
      },
    ) as HomeNextModel;
    assert.equal(model.next, "blocked");
    const nodes = renderer.render(
      "mobile/src/features/shift-open/HomeNextCard.tsx",
      "HomeNextCard",
      { model, isBusy: false },
    );
    const text = nodes.filter((node) => node.type === "Text").map((node) => node.props.children);
    const date = new Intl.DateTimeFormat(locale, {
      timeZone: "America/Mexico_City",
      dateStyle: "medium",
    }).format(new Date("2026-01-14T12:00:00Z"));
    assert.ok(
      text.includes(
        locale === "es-MX"
          ? `Tienes una jornada abierta (JOR-0003, M-03, ${date}). Primero cierra la jornada anterior con “Cerrar día”.`
          : `You have an open shift (JOR-0003, M-03, ${date}). First close the previous shift with “Close day”.`,
      ),
    );
    assert.ok(!text.includes(createTranslate(locale)("mobile.storage.saveFailed")));
    assert.ok(nodes.every((node) => node.type !== "TextInput"));
    const buttons = nodes.filter((node) => node.props.accessibilityRole === "button");
    assert.equal(buttons.length, 1);
    const [button] = buttons;
    assert.ok(button);
    assert.equal(button.props.accessibilityLabel, createTranslate(locale)("courier.tile.closeDay"));
    (button.props.onPress as () => void)();
    assert.deepEqual(routes, ["closeShift"]);
  }
});

void test("Home offers to recover the server shift over a sent opening by superseding it", async () => {
  const routes: string[] = [];
  const calls: string[] = [];
  const renderer = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1.3,
    stubs: {
      "use-organization-time-zone.ts": { useOrganizationTimeZone: () => "America/Mexico_City" },
      "NavigationProvider.tsx": {
        useNavigation: () => ({
          push: (route: { readonly name: string }) => routes.push(route.name),
        }),
      },
    },
  });
  const recovery = recoveryModel();
  const model = renderer.invoke("mobile/src/features/shift-open/use-home-next.ts", "useHomeNext", {
    ...recovery,
    state: { ...recovery.state, opening: { status: "sent" } },
    service: { supersede: () => Promise.resolve(void calls.push("supersede")) },
    run: async (action: () => Promise<unknown>) => (await action(), true),
  }) as HomeNextModel;
  assert.equal(model.reasonKey, "field.open.recoverySuperseded");
  assert.equal(model.actionKey, "field.open.recoverySupersede");
  assert.ok(model.go);
  model.go();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ["supersede"]);
  assert.deepEqual(routes, ["openShift"]);
});
