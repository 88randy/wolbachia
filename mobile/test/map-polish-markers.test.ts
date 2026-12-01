import assert from "node:assert/strict";
import { test } from "node:test";
import { darkTheme, lightTheme } from "@wolbachia/tokens";
import { formatMapDistance } from "../src/maps/map-distance.ts";
import { createTranslate } from "../src/i18n/translate.ts";
import { MAP_STATUSES } from "../src/maps/task-map-presentation.ts";
import type { MapPoint } from "../src/maps/map-types.ts";
import { ICON_PATHS } from "../src/ui/icon-paths.ts";
import { componentHarness, flattenStyle } from "./support/m-09-render.ts";

void test("distance labels use meters, decimal kilometers and grouped whole kilometers in both locales", () => {
  for (const locale of ["es-MX", "en"] as const) {
    const t = createTranslate(locale);
    for (const [meters, expected] of [
      [160, "160 m"],
      [1_200, "1.2 km"],
      [1_014_491, "1,014 km"],
      [1_000, "1 km"],
      [999.49, "999 m"],
      [999.5, "1 km"],
      [99_940, "99.9 km"],
      [100_000, "100 km"],
    ] as const) {
      const message = formatMapDistance(meters, locale);
      assert.equal(t(message.key, message.params), expected, `${locale}: ${String(meters)}`);
    }
  }
});

const POINT: MapPoint = {
  id: "selected-point",
  lat: 21,
  lng: -89.6,
  label: "OV-012",
  statusLabel: "Pending",
  status: "pending",
  tone: "info",
  icon: "clock",
  actionIcon: "search",
};

void test("all street pins show codes; selected and next pins remain emphasized", () => {
  for (const scheme of ["light", "dark"] as const) {
    const { render } = componentHarness({ locale: "en", scheme, fontScale: 1.3 });
    const draw = (isSelected: boolean, isNext = false) =>
      render("mobile/src/maps/MapMarkerBody.tsx", "MapMarkerBody", {
        point: { ...POINT, isNext },
        hasLabel: true,
        isSelected,
      });
    const pin = (isSelected: boolean, isNext = false) =>
      draw(isSelected, isNext)
        .map((node) => flattenStyle(node.props.style))
        .find((style) => style.borderBottomRightRadius !== undefined);
    const normal = pin(false);
    const selected = pin(true);
    const next = pin(false, true);
    assert.ok(Number(selected?.width) > Number(normal?.width));
    assert.ok(Number(selected?.borderWidth) > Number(normal?.borderWidth));
    assert.ok(Number(next?.borderWidth) > Number(normal?.borderWidth));
    assert.ok(draw(false).some((node) => node.props.children === POINT.label));
    assert.ok(draw(true).some((node) => node.props.children === POINT.label));
  }
});

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const [red = 0, green = 0, blue = 0] = channels;
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

void test("status pin glyphs stay distinct without color; glyphs and labels retain AA contrast", () => {
  const paths = Object.values(MAP_STATUSES).map((status) => ICON_PATHS[status.icon]);
  assert.equal(new Set(paths).size, Object.keys(MAP_STATUSES).length);
  for (const theme of [lightTheme, darkTheme]) {
    for (const status of Object.values(MAP_STATUSES)) {
      const colors = theme.color.status[status.tone];
      assertContrast(colors.fg, colors.bg, status.key);
      assertContrast(colors.fg, theme.color.surface, status.key);
    }
  }
});

function assertContrast(foreground: string, background: string, key: string): void {
  const [bright = 0, dark = 0] = [luminance(foreground), luminance(background)].sort(
    (first, second) => second - first,
  );
  assert.ok((bright + 0.05) / (dark + 0.05) >= 4.5, key);
}
