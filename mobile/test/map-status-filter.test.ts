import assert from "node:assert/strict";
import { test } from "node:test";
import { filterMapPoints, mapStatusCounts } from "../src/maps/map-status-filter.ts";
import type { MapPoint } from "../src/maps/map-types.ts";
import { relativeMapDate, withRelativeMapDates } from "../src/maps/map-relative-date.ts";
import { createTranslate } from "../src/i18n/translate.ts";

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

void test("relative map dates use the supplied organization day across month boundaries", () => {
  for (const [locale, today, yesterday] of [
    ["es-MX", "hoy", "ayer"],
    ["en", "today", "yesterday"],
  ] as const) {
    const t = createTranslate(locale);
    assert.equal(relativeMapDate("2026-12-01", "2026-12-01", t), today);
    assert.equal(relativeMapDate("2026-11-30", "2026-12-01", t), yesterday);
    assert.equal(relativeMapDate("2026-11-29", "2026-12-01", t), null);
    assert.equal(relativeMapDate("2026-12-02", "2026-12-01", t), null);
  }
});

void test("withRelativeMapDates labels by locale and leaves no label without today", () => {
  const due = { ...point("a"), dueDate: "2026-12-01" };
  const t = createTranslate("en");
  assert.equal(withRelativeMapDates([due], { today: "2026-12-01", t })[0]?.dueDateLabel, "today");
  assert.equal(withRelativeMapDates([due], { today: null, t })[0]?.dueDateLabel, null);
});

void test("status chips select every matching identity, including co-located tasks and unknown status", () => {
  const points = [point("a", "pending"), point("b", "sent"), point("c", "pending"), point("d")];
  assert.deepEqual(
    filterMapPoints(points, "pending").map(({ id }) => id),
    ["a", "c"],
  );
  assert.deepEqual(
    filterMapPoints(points, "unknown").map(({ id }) => id),
    ["d"],
  );
  assert.deepEqual(filterMapPoints(points, "all"), points);
  assert.equal(mapStatusCounts(points).pending, 2);
  assert.equal(mapStatusCounts(points).unknown, 1);
  assert.deepEqual(filterMapPoints(points, "rejected"), []);
});
