import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslate } from "../src/i18n/translate.ts";
import { MAP_STATUSES } from "../src/maps/task-map-presentation.ts";
import { componentHarness, flattenStyle } from "./support/m-09-render.ts";

void test("the legend shows skeletons during the local load instead of an empty result", () => {
  const { render } = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1.3,
    stubs: { "Skeleton.tsx": { Skeleton: "Skeleton" } },
  });
  const nodes = render("mobile/src/maps/MapLegendPanel.tsx", "MapLegendPanel", {
    points: [],
    snap: "peek",
    isLoading: true,
    onSelect: () => undefined,
    onLegend: () => undefined,
  });
  assert.ok(nodes.some(({ type }) => type === "Skeleton"));
  assert.ok(!nodes.some(({ type }) => type === "Text"));
});

void test("empty filter results offer a reset while an empty day retains its own message", () => {
  for (const locale of ["es-MX", "en"] as const) {
    let resets = 0;
    const { render } = componentHarness({
      locale,
      scheme: "dark",
      fontScale: 1.3,
      stubs: { "Button.tsx": { Button: "Button" } },
    });
    const props = {
      points: [],
      snap: "peek",
      onSelect: () => undefined,
      onLegend: () => undefined,
      onClearFilter: () => {
        resets++;
      },
    };
    const label = createTranslate(locale)("mobile.map.clearFilter");
    const filtered = render("mobile/src/maps/MapLegendPanel.tsx", "MapLegendPanel", props);
    const reset = filtered.find(({ props }) => props.label === label);
    assert.ok(reset);
    (reset.props.onPress as () => void)();
    assert.equal(resets, 1);
    const empty = render("mobile/src/maps/MapLegendPanel.tsx", "MapLegendPanel", {
      ...props,
      emptyMessage: createTranslate(locale)("mobile.map.emptyDay"),
    });
    assert.ok(!empty.some(({ props }) => props.label === label));
  }
});

void test("selected empty status remains reachable with a check and stronger border as other zero chips disappear", () => {
  const t = createTranslate("es-MX");
  const { render } = componentHarness({
    locale: "es-MX",
    scheme: "light",
    fontScale: 1.3,
    stubs: { "Icon.tsx": { Icon: "Icon" } },
  });
  const nodes = render("mobile/src/maps/MapStatusFilters.tsx", "MapStatusFilters", {
    points: [],
    filter: "pending",
    onFilter: () => undefined,
  });
  const chips = nodes.filter(({ props }) => props.accessibilityRole === "button");
  const selected = chips.find(
    ({ props }) => props.accessibilityLabel === `${t(MAP_STATUSES.pending.key)}, 0`,
  );
  const all = chips.find(
    ({ props }) => props.accessibilityLabel === `${t("mobile.map.allStatuses")}, 0`,
  );
  assert.ok(selected && all);
  assert.equal(chips.length, 2);
  assert.ok(
    Number(flattenStyle(selected.props.style).borderWidth) >
      Number(flattenStyle(all.props.style).borderWidth),
  );
  assert.equal(
    nodes.filter(({ type, props }) => type === "Icon" && props.name === "check").length,
    1,
  );
});
