import { expect, test } from "vitest";
import { defaultMapView, WORLD_VIEW } from "./default-view";

test("an empty map opens at the configured view, else the whole world", () => {
  const view = {
    longitude: -100.1,
    latitude: 19.5,
    zoom: 12,
    bounds: null,
    source: "center" as const,
  };
  expect(defaultMapView(view)).toEqual({ longitude: -100.1, latitude: 19.5, zoom: 12 });
  expect(defaultMapView(null)).toBe(WORLD_VIEW);
});

test("no Mérida coordinates remain in web sources outside tests and fixtures", () => {
  const files = import.meta.glob<string>(
    ["/src/**/*.{ts,tsx}", "!/src/**/*.test.{ts,tsx}", "!/src/**/*fixtures.ts"],
    {
      query: "?raw",
      import: "default",
      eager: true,
    },
  );
  const offenders = Object.entries(files)
    .filter(([, text]) => /-89\.\d/.test(text))
    .map(([path]) => path);
  expect(offenders).toEqual([]);
});
