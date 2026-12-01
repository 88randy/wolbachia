import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { messages } from "@wolbachia/i18n";
import { darkTheme, web } from "@wolbachia/tokens";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { setupI18n } from "../../i18n/setup-i18n";
import { PermitZone } from "./PermitZone";
import type { PermitStatus } from "./permit-status";

interface MapProps {
  initialViewState: { bounds: number[][] };
  onError: () => void;
  children: ReactNode;
}
interface LayerProps {
  id: string;
  paint: Record<string, unknown>;
}
const { maps, layers, sources } = vi.hoisted(() => ({
  maps: [] as unknown[],
  layers: [] as unknown[],
  sources: [] as unknown[],
}));
vi.mock("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url", () => ({
  default: "/assets/map-worker-test.js",
}));
// The adapter contract, not WebGL: jsdom cannot render a map.
vi.mock("react-map-gl/maplibre", () => ({
  default: (props: MapProps) => {
    maps.push(props);
    return (
      <div role="region" aria-label="MapLibre boundary">
        <button type="button" onClick={props.onError}>
          Style failure
        </button>
        {props.children}
      </div>
    );
  },
  Source: (props: { data: unknown; children: ReactNode }) => {
    sources.push(props.data);
    return props.children;
  },
  Layer: (props: LayerProps) => {
    layers.push(props);
    return null;
  },
}));

const copy = messages.en;
const POLYGON = {
  type: "Polygon",
  coordinates: [
    [
      [-99.1, 19.4],
      [-99.0, 19.4],
      [-99.0, 19.5],
      [-99.1, 19.4],
    ],
  ],
};

beforeEach(() => {
  vi.stubGlobal("WebGL2RenderingContext", vi.fn());
  vi.stubEnv("VITE_MAP_TILES_URL", "");
  vi.stubEnv("VITE_MAP_ATTRIBUTION", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  maps.length = 0;
  layers.length = 0;
  sources.length = 0;
});

async function renderZone(geometry: unknown, status: PermitStatus = "valid") {
  const i18n = await setupI18n("en");
  return render(
    <I18nextProvider i18n={i18n}>
      <PermitZone geometry={geometry} status={status} />
    </I18nextProvider>,
  );
}

function lineLayer() {
  return layers.find((layer) => (layer as LayerProps).id === "permit-zone-line") as LayerProps;
}

test("the map draws the permit polygon, fits its bounds and keeps the vertex table", async () => {
  await renderZone(POLYGON);
  await screen.findByRole("region", { name: "MapLibre boundary" });
  expect(sources[0]).toMatchObject({ geometry: POLYGON });
  expect((maps[0] as MapProps).initialViewState.bounds).toEqual([
    [-99.1, 19.4],
    [-99.0, 19.5],
  ]);
  expect(screen.getByRole("table", { name: copy["permits.zone.caption"] })).toBeDefined();
  expect(screen.getByText(copy["permits.zone.legendSolid"])).toBeDefined();
  expect(lineLayer().paint).not.toHaveProperty("line-dasharray");
});

test("a blocked permit is drawn with a dashed outline and says so in the legend", async () => {
  await renderZone(POLYGON, "suspended");
  await screen.findByRole("region", { name: "MapLibre boundary" });
  expect(lineLayer().paint).toHaveProperty("line-dasharray");
  expect(screen.getByText(copy["permits.zone.legendDashed"])).toBeDefined();
  expect(screen.getByText(copy["permits.zone.legendLabel"])).toBeDefined();
  expect(lineLayer().paint).toMatchObject({
    "line-width": web.mapZone.strokeWidth,
    "line-dasharray": web.mapZone.dash,
  });
});

test("the dark theme draws the zone with the dark status color", async () => {
  document.documentElement.dataset["theme"] = "dark";
  try {
    await renderZone(POLYGON, "suspended");
    await screen.findByRole("region", { name: "MapLibre boundary" });
    expect(lineLayer().paint).toMatchObject({
      "line-color": darkTheme.color.status.critical.fg,
    });
  } finally {
    delete document.documentElement.dataset["theme"];
  }
});

test("a malformed zone shows one coded notice, with no contradicting empty text and no map", async () => {
  await renderZone({ type: "Polygon", coordinates: [[[1, 2]]] });
  expect(screen.getByText(copy["permits.zone.invalid"])).toBeDefined();
  expect(screen.getByText("permit_zone_invalid")).toBeDefined();
  expect(screen.queryByText(copy["permits.zone.none"])).toBeNull();
  expect(maps).toHaveLength(0);
});

test("a missing zone shows only the empty state", async () => {
  await renderZone(undefined);
  expect(screen.getByText(copy["permits.zone.none"])).toBeDefined();
  expect(screen.queryByText(copy["permits.zone.invalid"])).toBeNull();
  expect(maps).toHaveLength(0);
});

test("without WebGL2 the notice appears and the table stays", async () => {
  vi.stubGlobal("WebGL2RenderingContext", undefined);
  await renderZone(POLYGON);
  expect(screen.getByText(copy["permits.zone.viewUnavailable"])).toBeDefined();
  expect(screen.getByRole("table", { name: copy["permits.zone.caption"] })).toBeDefined();
  expect(maps).toHaveLength(0);
});

test("a tile or style error swaps the map for the notice and keeps the table", async () => {
  await renderZone(POLYGON);
  await userEvent.click(await screen.findByRole("button", { name: "Style failure" }));
  expect(screen.getByText(copy["permits.zone.viewUnavailable"])).toBeDefined();
  expect(screen.getByRole("table", { name: copy["permits.zone.caption"] })).toBeDefined();
});
