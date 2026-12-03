import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";
import { componentHarness, minHeightOf } from "./support/m-09-render.ts";
import type { RenderNode } from "./support/m-09-render.ts";

const FEATURE = "mobile/src/features/scanner/";
const UI_CASES = (["es-MX", "en"] as const).flatMap((locale) =>
  (["light", "dark"] as const).map((scheme) => ({ locale, scheme, fontScale: 1.3 })),
);
const noop = () => undefined;
function texts(nodes: readonly RenderNode[]) {
  return nodes.filter(({ type }) => type === "Text").map(({ props }) => props.children);
}
const MANUAL = { react: { useState: () => [true, noop] } };
function scannerModel(read: (code: string, isManual: boolean) => Promise<void>) {
  return {
    error: "unavailable",
    cameraError: "denied",
    isCameraVisible: false,
    isBusy: false,
    isRequesting: false,
    code: "OV-1",
    setCode: noop,
    read,
    start: () => Promise.resolve(),
    settings: noop,
    retry: noop,
    future: { warning: null, reason: null, setReason: noop, continue: noop, cancel: noop },
  };
}
void test("P11 future warning gives only localized Continue and Cancel at 130 percent in both themes", () => {
  for (const config of UI_CASES) {
    const choices: boolean[] = [];
    const nodes = componentHarness(config).render(
      `${FEATURE}FutureTaskNotice.tsx`,
      "FutureTaskNotice",
      {
        warning: { taskId: "future-task", dueDate: "2026-12-02", reasons: [] },
        reason: { earlyReasonCode: null, earlyReasonNote: "" },
        onReasonChange: noop,
        onContinue: () => choices.push(true),
        onCancel: () => choices.push(false),
      },
    );
    const weekday = config.locale === "en" ? "Wednesday" : "miércoles";
    assert.ok(
      texts(nodes).includes(
        messages[config.locale]["field.scan.earlyWarning"].replace("{day}", weekday),
      ),
    );
    for (const key of ["field.scan.continue", "field.action.cancel"] as const) {
      const button = nodes.find(
        ({ props }) => props.accessibilityLabel === messages[config.locale][key],
      );
      assert.ok(button && minHeightOf(button) >= 48);
      (button.props.onPress as () => void)();
    }
    assert.deepEqual(choices, [true, false]);
    assert.equal(
      nodes.some(({ type }) => type === "TextInput"),
      false,
    );
  }
});
void test("P11 early warning lists catalog reasons; Continue waits for one, and Other for its note (#391)", () => {
  const item = (code: string, is_other = false) => ({
    code,
    label_es: `${code} es`,
    label_en: `${code} en`,
    is_other,
    requires_photo: false,
  });
  const warning = {
    taskId: "future-task",
    dueDate: "2026-12-02",
    reasons: [item("flooded"), item("other", true)],
  };
  for (const config of UI_CASES) {
    const render = (reason: { earlyReasonCode: string | null; earlyReasonNote: string }) => {
      const changes: unknown[] = [];
      const nodes = componentHarness(config).render(
        `${FEATURE}FutureTaskNotice.tsx`,
        "FutureTaskNotice",
        {
          warning,
          reason,
          onReasonChange: (next: unknown) => changes.push(next),
          onContinue: noop,
          onCancel: noop,
        },
      );
      const proceed = nodes.find(
        ({ props }) => props.accessibilityLabel === messages[config.locale]["field.scan.continue"],
      );
      return { nodes, changes, isBlocked: Boolean(proceed?.props.disabled) };
    };
    const empty = render({ earlyReasonCode: null, earlyReasonNote: "" });
    assert.ok(texts(empty.nodes).includes(messages[config.locale]["field.scan.earlyReasonLabel"]));
    assert.equal(empty.isBlocked, true);
    const label = config.locale === "en" ? "flooded en" : "flooded es";
    const option = empty.nodes.find(({ props }) => props.accessibilityLabel === label);
    assert.ok(option);
    (option.props.onPress as () => void)();
    // The render harness evaluates the component in its own realm: compare plain JSON.
    assert.equal(
      JSON.stringify(empty.changes),
      JSON.stringify([{ earlyReasonCode: "flooded", earlyReasonNote: "" }]),
    );
    assert.equal(render({ earlyReasonCode: "flooded", earlyReasonNote: "" }).isBlocked, false);
    const other = render({ earlyReasonCode: "other", earlyReasonNote: "" });
    assert.equal(other.isBlocked, true);
    assert.ok(other.nodes.some(({ type }) => type === "TextInput"));
    assert.equal(render({ earlyReasonCode: "other", earlyReasonNote: "Gate" }).isBlocked, false);
  }
});
void test("P11 a typed code is always offered, and a camera problem opens it by itself across locales/themes at 130 percent", () => {
  for (const config of UI_CASES) {
    const { locale } = config;
    const reads: [string, boolean][] = [];
    const model = scannerModel((code, isManual) => {
      reads.push([code, isManual]);
      return Promise.resolve();
    });
    // Closed by default: the invalid result is explained and "damaged label" is the only way in.
    const closed = componentHarness(config).render(
      `${FEATURE}ScannerControls.tsx`,
      "ScannerControls",
      {
        model: { ...model, cameraError: null },
      },
    );
    assert.ok(texts(closed).includes(messages[locale]["field.scan.unavailable"]));
    assert.equal(
      closed.find(({ type }) => type === "TextInput"),
      undefined,
    );
    const damaged = closed.find(
      ({ props }) => props.accessibilityLabel === messages[locale]["field.scan.typeCode"],
    );
    assert.ok(damaged && minHeightOf(damaged) >= 48);
    // A camera problem opens the typed code by itself, with the button that fixes the camera.
    const problem = componentHarness(config).render(
      `${FEATURE}ScannerControls.tsx`,
      "ScannerControls",
      { model },
    );
    assert.ok(problem.find(({ type }) => type === "TextInput"));
    // Open: the typed code is retained, editable, and Use this code reads it as manual input.
    const nodes = componentHarness({ ...config, stubs: MANUAL }).render(
      `${FEATURE}ScannerControls.tsx`,
      "ScannerControls",
      { model },
    );
    const input = nodes.find(({ type }) => type === "TextInput");
    assert.ok(input);
    assert.equal(input.props.value, "OV-1");
    assert.equal(input.props.editable, true);
    assert.equal(input.props.accessibilityLabel, messages[locale]["field.scan.codeLabel"]);
    const lookup = nodes.find(
      ({ props }) => props.accessibilityLabel === messages[locale]["field.scan.useCode"],
    );
    assert.ok(lookup && lookup.props.disabled === false && minHeightOf(lookup) >= 48);
    (lookup.props.onPress as () => void)();
    assert.deepEqual(reads, [["OV-1", true]]);
    for (const text of nodes.filter(({ type }) => type === "Text"))
      assert.equal(text.props.numberOfLines, undefined);
  }
});
const P12_RESOURCE = {
  kind: "lot",
  id: "lot-uuid",
  code: "L-SYN-7",
  supply: {
    assignmentId: "assignment-uuid",
    revision: 7,
    date: "2026-11-09",
    lineId: "line-uuid",
    unitId: "unit-version-uuid",
    expected: "2.500000",
    supplyName: "Synthetic bag of eggs",
    unitLabel: "Bag of 500",
    expiryDate: "2026-12-09",
    expiryState: "known",
  },
};
function p12(config: (typeof UI_CASES)[number], resource: object) {
  return texts(
    componentHarness(config).render(`${FEATURE}SupplyDetails.tsx`, "SupplyDetails", { resource }),
  );
}
void test("P12 shows lot code, supply and unit labels and expiry with its source, never internal ids", () => {
  for (const config of UI_CASES) {
    const m = messages[config.locale];
    const content = p12(config, P12_RESOURCE);
    for (const value of [
      "Synthetic bag of eggs",
      m["field.scan.supplyLot"].replace("{code}", "L-SYN-7"),
      m["field.scan.supplyUnit"].replace("{unit}", "Bag of 500"),
      m["field.scan.supplyQuantity"].replace("{quantity}", "2.500000"),
      m["field.scan.supplyDate"].replace("{date}", "2026-11-09"),
      m["field.scan.supplyExpiry"].replace("{date}", "2026-12-09"),
    ])
      assert.ok(content.includes(value), value);
    for (const absent of [
      m["field.scan.supplyMissing"],
      m["field.scan.supplyExpiryUnknown"],
      m["field.scan.supplyNoExpiry"],
    ])
      assert.ok(!content.includes(absent), absent);
    for (const internal of ["lot-uuid", "unit-version-uuid", "assignment-uuid", "line-uuid", "7"])
      assert.ok(!content.includes(internal), internal);
  }
});
void test("P12 keeps unknown expiry apart from a non-expiring supply and explains missing metadata", () => {
  for (const config of UI_CASES) {
    const m = messages[config.locale];
    const notApplicable = p12(config, {
      ...P12_RESOURCE,
      supply: { ...P12_RESOURCE.supply, expiryDate: null, expiryState: "not_applicable" },
    });
    assert.ok(notApplicable.includes(m["field.scan.supplyNoExpiry"]));
    assert.ok(!notApplicable.includes(m["field.scan.supplyExpiryUnknown"]));
    const missing = p12(config, {
      ...P12_RESOURCE,
      code: null,
      supply: {
        ...P12_RESOURCE.supply,
        supplyName: null,
        unitLabel: null,
        expiryDate: null,
        expiryState: "unknown",
      },
    });
    for (const value of [
      m["field.scan.supplyTitle"],
      m["field.scan.supplyExpiryUnknown"],
      m["field.scan.supplyMissing"],
      m["field.scan.supplyQuantity"].replace("{quantity}", "2.500000"),
    ])
      assert.ok(missing.includes(value), value);
    assert.ok(!missing.includes(m["field.scan.supplyNoExpiry"]));
    assert.ok(!missing.some((text) => String(text).includes("{")), "no raw placeholder");
    const unknown = p12(config, { ...P12_RESOURCE, supply: null });
    assert.ok(unknown.includes(m["field.scan.unavailable"]));
  }
});
