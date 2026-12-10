import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseBundle } from "../src/features/day/bundle-parser.ts";
import { dayInitialViewFor, initialViewFor } from "../src/maps/map-geo.ts";
import { parseMapView } from "../src/maps/map-view-cache.ts";

const VIEW = { longitude: -100.1, latitude: 19.5, zoom: 12 };
const EXTENT = [-101, 19, -99, 20] as const;

void test("an empty map opens at the center's view before the extract bounds or the world", () => {
  assert.deepEqual(initialViewFor([], [], { fallback: EXTENT, view: VIEW }), {
    center: [-100.1, 19.5],
    zoom: 12,
  });
  assert.deepEqual(dayInitialViewFor([], [], { fallback: EXTENT, view: VIEW }), {
    center: [-100.1, 19.5],
    zoom: 12,
  });
  assert.ok("bounds" in initialViewFor([], [], { fallback: EXTENT, view: null }));
  assert.deepEqual(initialViewFor([], []), { center: [0, 0], zoom: 1 });
});

void test("shown points still win over the configured view", () => {
  const point = {
    id: "p",
    lat: 21,
    lng: -89,
    label: "P",
    statusLabel: "",
    tone: "neutral",
    icon: "pin",
  } as unknown as Parameters<typeof initialViewFor>[0][number];
  assert.ok("bounds" in initialViewFor([point], [], { view: VIEW }));
});

void test("the bootstrap map view is parsed defensively and kept in the bundle meta", () => {
  assert.deepEqual(parseMapView({ ...VIEW, bounds: null, source: "center" }), VIEW);
  for (const bad of [null, {}, { ...VIEW, zoom: 30 }, { ...VIEW, latitude: Number.NaN }, "x"])
    assert.equal(parseMapView(bad), null);
  const body = {
    bundle_version: "b",
    schema_version: "1",
    scope_revision: "r",
    cursor: "c",
    next_change_at: null,
    map_manifest_ready: false,
    map_view: { ...VIEW, bounds: null, source: "organization" },
    assignments: [],
    map_manifests: [],
  };
  assert.deepEqual(parseBundle(body, new Date(0)).meta.map_view, VIEW);
  const older = { ...body, map_view: undefined };
  assert.equal(parseBundle(older, new Date(0)).meta.map_view, null);
});

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/(\.test\.tsx?|fixtures?\.tsx?)$/.test(name) ? [path] : [];
  });
}

void test("no Mérida coordinates remain in the app sources", () => {
  const merida = /-89\.\d/;
  const offenders = sources(join(import.meta.dirname, "..", "src")).filter((path) =>
    merida.test(readFileSync(path, "utf8")),
  );
  assert.deepEqual(offenders, []);
});
