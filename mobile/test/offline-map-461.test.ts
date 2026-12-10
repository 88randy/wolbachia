import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { departureGate, isMapReady } from "../src/features/shift-open/domain.ts";
import type { MapPreparation, OpenShiftDraft } from "../src/features/shift-open/domain.ts";
import { prepareMaps } from "../src/features/shift-open/map-preparation.ts";
import type { MapCoverageFacts } from "../src/features/shift-open/map-preparation.ts";
import { installExtract, MapInstallError, tilesUrl } from "../src/maps/map-install.ts";
import type { LocalMapFile, MapFileSystem } from "../src/maps/map-install.ts";
import type { MapManifest } from "../src/features/day/types.ts";

const ORIGIN = "http://192.168.1.20:8000";
const sha = (bytes: string) => createHash("sha256").update(bytes).digest("hex");

/** In-memory `maps/` directory; `served` is what the tile route answers per URL. */
function memoryFiles(served: Record<string, string>, free = 1_000_000) {
  const files = new Map<string, string>();
  const entry = (name: string): LocalMapFile => ({
    name,
    uri: `file:///maps/${name}`,
    size: files.get(name)?.length ?? 0,
  });
  const fs: MapFileSystem = {
    list: () => [...files.keys()].filter((name) => !name.endsWith(".part")).map(entry),
    freeBytes: () => free,
    download(url, part) {
      const body = served[url];
      if (body === undefined) return Promise.reject(new Error("offline"));
      files.set(part, body);
      return Promise.resolve(entry(part));
    },
    sha256: (uri) => {
      const body = files.get(uri.replace("file:///maps/", ""));
      return body === undefined ? Promise.reject(new Error("missing")) : Promise.resolve(sha(body));
    },
    promote(part, name) {
      files.set(name, files.get(part) ?? "");
      files.delete(part);
      return Promise.resolve(entry(name));
    },
    remove: (name) => void files.delete(name),
  };
  return { fs, files };
}

function manifest(quadrant: string, version: string, body: string): MapManifest {
  return {
    asset_id: "city.pmtiles",
    quadrant_id: quadrant,
    version,
    sha256: sha(body),
    size_bytes: body.length,
    licensed: true,
  };
}
const V1 = "PMTiles-v1-bytes";
const V2 = "PMTiles-v2-bytes!";

void test("a new version replaces the old file only after size and hash verification", async () => {
  const v1 = manifest("q1", "1", V1);
  const v2 = manifest("q1", "2", V2);
  const { fs, files } = memoryFiles({ [tilesUrl(ORIGIN, v1)]: V1, [tilesUrl(ORIGIN, v2)]: V2 });
  assert.equal(
    tilesUrl(ORIGIN, v2),
    `${ORIGIN}/api/v1/map-tiles/city/2.pmtiles?sha256=${v2.sha256}`,
  );
  await installExtract(fs, ORIGIN, v1);
  assert.deepEqual([...files.keys()], ["city-1.pmtiles"]);
  await installExtract(fs, ORIGIN, v2);
  assert.deepEqual([...files.keys()], ["city-2.pmtiles"]);
  assert.equal(files.get("city-2.pmtiles"), V2);
});

void test("a hash failure or full storage keeps the old file and reports a code", async () => {
  const v1 = manifest("q1", "1", V1);
  const v2 = manifest("q1", "2", V2);
  const corrupt = memoryFiles({
    [tilesUrl(ORIGIN, v1)]: V1,
    [tilesUrl(ORIGIN, v2)]: "PMTiles-v2-bytes?",
  });
  await installExtract(corrupt.fs, ORIGIN, v1);
  await assert.rejects(installExtract(corrupt.fs, ORIGIN, v2), (error: unknown) => {
    assert.ok(error instanceof MapInstallError);
    assert.equal(error.code, "map_verification_failed");
    return true;
  });
  assert.deepEqual([...corrupt.files.keys()], ["city-1.pmtiles"]); // no `.part` left either
  const full = memoryFiles({ [tilesUrl(ORIGIN, v2)]: V2 }, 3);
  await assert.rejects(installExtract(full.fs, ORIGIN, v2), { code: "map_storage_full" });
});

function facts(
  manifests: readonly MapManifest[],
  dayQuadrants: readonly string[],
): MapCoverageFacts {
  return { manifests, dayQuadrants, quadrantCodes: { q1: "C-01", q2: "C-02" } };
}
async function prepare(files: MapFileSystem, input: MapCoverageFacts): Promise<MapPreparation> {
  return prepareMaps(
    { getOrigin: () => ORIGIN, readFacts: () => Promise.resolve(input), files },
    () => Promise.resolve(),
  );
}

void test("coverage: ready only when every day quadrant has a verified covering file", async () => {
  const q1 = manifest("q1", "1", V1);
  const served = { [tilesUrl(ORIGIN, q1)]: V1 };
  const covered = await prepare(memoryFiles(served).fs, facts([q1], ["q1"]));
  assert.deepEqual(covered.coverage, ["q1"]);
  assert.equal(isMapReady(covered), true);

  const uncovered = await prepare(memoryFiles(served).fs, facts([q1], ["q1", "q2"]));
  assert.deepEqual([uncovered.coverage, uncovered.missing], [["q1"], ["C-02"]]);
  assert.equal(isMapReady(uncovered), false);

  const offline = await prepare(memoryFiles({}).fs, facts([q1], ["q1"]));
  assert.deepEqual([offline.status, offline.missing], ["failed", ["C-01"]]);
});

void test("offline-first: a verified file on the phone is ready with no network", async () => {
  const q1 = manifest("q1", "1", V1);
  const disk = memoryFiles({ [tilesUrl(ORIGIN, q1)]: V1 });
  await installExtract(disk.fs, ORIGIN, q1);
  const offline = { ...disk.fs, download: () => Promise.reject(new Error("airplane mode")) };
  const ready = await prepare(offline, facts([q1], ["q1"]));
  assert.equal(isMapReady(ready), true);
});

const CATALOG = {
  version: "c1",
  items: [
    {
      code: "brakes",
      label_es: "Frenos",
      label_en: "Brakes",
      is_other: false,
      requires_photo: false,
    },
  ],
};
const DRAFT: OpenShiftDraft = {
  clientShiftId: "shift",
  openingEventId: "opening",
  catalogVersion: "c1",
  motorcycle_code: "M-1",
  checks: [{ item: "brakes", result: "ok" }],
  odometer_km: "1200",
  photoRefs: [],
  note: "",
  step: "maps",
};

void test("departure gate at rule 1: a covering verified extract departs, a missing one blocks", async () => {
  const q1 = manifest("q1", "1", V1);
  const served = { [tilesUrl(ORIGIN, q1)]: V1 };
  const gate = (map: MapPreparation, requiresOfflineMap: boolean) =>
    departureGate({ draft: DRAFT, catalog: CATALOG, map, requiresOfflineMap });
  const ready = await prepare(memoryFiles(served).fs, facts([q1], ["q1"]));
  assert.equal(gate(ready, true), null);
  const missing = await prepare(memoryFiles(served).fs, facts([q1], ["q1", "q2"]));
  assert.equal(gate(missing, true), "map");
  assert.deepEqual(missing.missing, ["C-02"]); // P7 names them in the notice
  assert.equal(gate(missing, false), null); // rule 0: recommended only
});

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : [path];
  });
}

void test("no hard-coded merida remains in mobile/src (the IANA zone name is not a map)", () => {
  const offenders = sources(join(import.meta.dirname, "..", "src")).filter((path) =>
    /merida/i.test(readFileSync(path, "utf8").replaceAll("America/Merida", "")),
  );
  assert.deepEqual(offenders, []);
});
