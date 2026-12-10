import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { LOCALES } from "../src/index.ts";
import { COUNTRY_ZONES } from "../src/regions.generated.ts";
import {
  BACKEND_COUNTRIES_FILE,
  BACKEND_LOCALES_FILE,
  countryZones,
} from "../scripts/registries.ts";

const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));

void describe("locale and country registries (#462 S6)", () => {
  void test("every catalog folder is registered and every registered locale has a folder", () => {
    const folders = readdirSync(new URL("../src/locales/", import.meta.url), {
      withFileTypes: true,
    })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    assert.deepEqual([...LOCALES].sort(), folders);
  });

  // A stale copy means someone skipped `npm run generate`; CI fails here.
  void test("the generated copies match their sources", () => {
    const zones = countryZones();
    assert.deepEqual(COUNTRY_ZONES, zones);
    assert.deepEqual(readJson(BACKEND_COUNTRIES_FILE), Object.keys(zones));
    assert.deepEqual(readJson(BACKEND_LOCALES_FILE), LOCALES);
  });

  void test("the country list is the full ISO 3166-1 alpha-2 set with real zones", () => {
    const zones = countryZones();
    assert.equal(Object.keys(zones).length, 249);
    assert.equal("XX" in zones, false);
    assert.deepEqual(zones["MX"]?.slice(0, 1), ["America/Mexico_City"]);
    assert.ok(zones["PA"]?.includes("America/Panama"));
    assert.ok(zones["KY"]?.includes("America/Panama"), "shared zones are listed per country");
  });
});
