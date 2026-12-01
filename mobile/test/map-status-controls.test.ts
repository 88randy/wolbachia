import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslate } from "../src/i18n/translate.ts";
import type { MapStatusFilter } from "../src/maps/map-status-filter.ts";
import type { MapPoint } from "../src/maps/map-types.ts";
import { MAP_STATUSES } from "../src/maps/task-map-presentation.ts";
import { componentHarness, minHeightOf } from "./support/m-09-render.ts";

const point = (id: string, status?: MapPoint["status"]): MapPoint => ({
  id,
  status,
  lat: 21,
  lng: -89.6,
  label: id,
  statusLabel: "",
  tone: "info",
  icon: "clock",
});

void test("status chips expose their counts and selected state and invoke the matching filter including unknown", () => {
  const points = [
    point("pending-a", "pending"),
    point("pending-b", "pending"),
    point("sent", "sent"),
    point("unknown"),
  ];
  for (const locale of ["es-MX", "en"] as const) {
    const selected: MapStatusFilter[] = [];
    const t = createTranslate(locale);
    const harness = componentHarness({ locale, scheme: "dark", fontScale: 1.3 });
    const nodes = harness.render("mobile/src/maps/MapStatusFilters.tsx", "MapStatusFilters", {
      points,
      filter: "pending",
      onFilter: (status: MapStatusFilter) => selected.push(status),
    });
    const chips = nodes.filter(({ props }) => props.accessibilityRole === "button");
    const all = chips.find(
      ({ props }) => props.accessibilityLabel === `${t("mobile.map.allStatuses")}, 4`,
    );
    const pending = chips.find(
      ({ props }) => props.accessibilityLabel === `${t(MAP_STATUSES.pending.key)}, 2`,
    );
    const unknown = chips.find(
      ({ props }) => props.accessibilityLabel === `${t(MAP_STATUSES.unknown.key)}, 1`,
    );
    assert.ok(all && pending && unknown);
    assert.equal((pending.props.accessibilityState as { selected: boolean }).selected, true);
    assert.equal((unknown.props.accessibilityState as { selected: boolean }).selected, false);
    assert.ok(chips.every((chip) => minHeightOf(chip) >= 48));
    (unknown.props.onPress as () => void)();
    (all.props.onPress as () => void)();
    assert.deepEqual(selected, ["unknown", "all"]);
  }
});

void test("map header announces authoritative progress before its reachable Lista/Mapa navigation", () => {
  const harness = componentHarness({ locale: "es-MX", scheme: "light", fontScale: 1.3 });
  let listOpens = 0;
  const nodes = harness.render("mobile/src/maps/MapRouteHeader.tsx", "MapRouteHeader", {
    completed: 12,
    total: 34,
    onViewList: () => {
      listOpens += 1;
    },
  });
  const progress = nodes.find(({ props }) => props.accessibilityRole === "progressbar");
  const tabs = nodes.filter(({ props }) => props.accessibilityRole === "tab");
  const [list, map] = tabs;
  assert.ok(progress && list && map);
  assert.ok(nodes.indexOf(progress) < nodes.indexOf(list));
  assert.deepEqual(
    { ...(progress.props.accessibilityValue as object) },
    { min: 0, max: 34, now: 12 },
  );
  assert.equal(list.props.accessibilityLabel, "Lista");
  assert.equal((map.props.accessibilityState as { selected: boolean }).selected, true);
  assert.ok(tabs.every((tab) => minHeightOf(tab) >= 48));
  (list.props.onPress as () => void)();
  assert.equal(listOpens, 1);
});
