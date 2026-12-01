import assert from "node:assert/strict";
import { test } from "node:test";
import {
  INITIAL_MAP_SHEET,
  adjacentSheetSnap,
  mapSheetHeights,
  nearestSheetSnap,
  transitionMapSheet,
} from "../src/maps/map-sheet-state.ts";

void test("point selection replaces the legend and close returns to its persistent peek", () => {
  const legend = transitionMapSheet(INITIAL_MAP_SHEET, { type: "legend" });
  assert.deepEqual(legend, { snap: "half", selectedId: null });
  const card = transitionMapSheet(legend, { type: "select", id: "point-a" });
  assert.deepEqual(card, { snap: "peek", selectedId: "point-a" });
  assert.deepEqual(
    transitionMapSheet({ ...card, snap: "full" }, { type: "close" }),
    INITIAL_MAP_SHEET,
  );
  assert.deepEqual(transitionMapSheet(card, { type: "legend" }), legend);
  assert.deepEqual(transitionMapSheet(legend, { type: "legend" }), INITIAL_MAP_SHEET);
});

void test("drag release and non-gesture controls reach three bounded detents after rotation or enlarged text", () => {
  const sizes = [360, 640, 800].flatMap((height) =>
    [1, 1.3].map((textScale) => ({ height, textScale })),
  );
  for (const { height, textScale } of sizes) {
    const heights = mapSheetHeights(height, textScale);
    assert.ok(heights.peek < heights.half && heights.half < heights.full);
    assert.ok(heights.full < height);
    assert.equal(nearestSheetSnap(heights.peek - 20, heights), "peek");
    assert.equal(nearestSheetSnap(heights.full + 20, heights), "full");
    if (heights.half !== heights.peek)
      assert.equal(nearestSheetSnap(heights.half, heights), "half");
  }
  assert.equal(adjacentSheetSnap("peek", "collapse"), "peek");
  assert.equal(adjacentSheetSnap("peek", "expand"), "half");
  assert.equal(adjacentSheetSnap("half", "expand"), "full");
  assert.equal(adjacentSheetSnap("full", "expand"), "full");
  assert.equal(adjacentSheetSnap("full", "collapse"), "half");
});
