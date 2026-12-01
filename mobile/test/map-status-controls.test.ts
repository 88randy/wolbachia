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
