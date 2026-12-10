import { expect, test } from "vitest";
import { countryName, languageName } from "../../format/display-names";
import { COUNTRIES, defaultTimezone, zonesOf } from "./timezones";

test("the wizard offers every ISO 3166-1 country and never XX (#462 S6)", () => {
  expect(COUNTRIES).toHaveLength(249);
  expect(COUNTRIES).toContain("PA");
  expect(COUNTRIES).not.toContain("XX");
});

test("each country lists its own zones; uninhabited codes list none", () => {
  expect(defaultTimezone("MX")).toBe("America/Mexico_City");
  expect(zonesOf("MX")).toContain("America/Merida");
  expect(zonesOf("KY")).toEqual(["America/Panama"]);
  expect(zonesOf("BV")).toEqual([]);
  expect(zonesOf("XX")).toEqual([]);
});

test("countries and languages are named by the runtime, not by catalog keys", () => {
  expect(countryName("MX", "es-MX")).toBe("México");
  expect(countryName("MX", "en")).toBe("Mexico");
  expect(languageName("es-MX", "es-MX")).toMatch(/^Español.*México/);
  expect(languageName("en", "en")).toBe("English");
});
