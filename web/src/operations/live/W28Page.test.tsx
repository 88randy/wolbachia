import { screen, waitFor } from "@testing-library/react";
import type { Schemas } from "@wolbachia/api-client";
import { axe } from "jest-axe";
import { afterEach, expect, test, vi } from "vitest";
import { apiError, createFakeApi, makeMe } from "../../test/fake-api";
import type { FakeApiRoutes } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";

const LUIS = "00000000-0000-4000-8000-0000000000a1";
const ROSA = "00000000-0000-4000-8000-0000000000b2";
const PEDRO = "00000000-0000-4000-8000-0000000000c3";
const TRACKING = ["shift.read", "courier_track.read"];
const POSITIONS = "GET /api/v1/shifts/positions/";
const shiftIdOf = (courier: string) => courier.replace("0000000000", "1111111111");
const TRACK = "GET /api/v1/shifts/" + shiftIdOf(LUIS) + "/track/";

function shift(courier: string, code: string): Schemas["Shift"] {
  return {
    id: shiftIdOf(courier),
    code,
    courier,
    device: "00000000-0000-4000-8000-000000000002",
    motorcycle: "00000000-0000-4000-8000-000000000003",
    motorcycle_code: "M-03",
    status: "open",
    opened_at_device: "2026-11-24T14:00:00Z",
    opened_event: "00000000-0000-4000-8000-000000000004",
    odometer_open_km: 100,
    open_note: "",
    closed_at_device: null,
    closed_event: null,
    odometer_close_km: null,
    close_note: "",
    checks: [],
    created_at: "2026-11-24T14:00:00Z",
  };
}

function position(courier: string, minutesAgo: number): Schemas["LastPosition"] {
  // Seconds of slack keep the whole minutes stable while the test runs.
  const recorded = new Date(Date.now() - minutesAgo * 60_000 - 5_000).toISOString();
  return {
    shift_id: shiftIdOf(courier),
    shift_code: "JOR-1",
    courier,
    motorcycle_code: "M-03",
    lat: 19.4,
    lng: -99.1,
    accuracy_m: 8,
    recorded_at: recorded,
    received_at: recorded,
  };
}

const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

async function openLive(options: {
  permissions: string[];
  path?: string;
  routes?: FakeApiRoutes;
  language?: "es-MX" | "en";
}) {
  const api = createFakeApi({
    "GET /api/v1/me/": () =>
      Response.json(makeMe({ permissions: [...options.permissions, "user.lookup"] })),
    "GET /api/v1/shifts/": () =>
      Response.json(page([shift(LUIS, "JOR-1"), shift(ROSA, "JOR-2"), shift(PEDRO, "JOR-3")])),
    "GET /api/v1/quadrant-assignments/": () => Response.json(page([])),
    "GET /api/v1/quadrants/": () => Response.json(page([])),
    "GET /api/v1/lookups/users/": () =>
      Response.json(
        page([
          { id: LUIS, display_name: "Luis", is_courier: true },
          { id: ROSA, display_name: "Rosa", is_courier: true },
          { id: PEDRO, display_name: "Pedro", is_courier: true },
        ]),
      ),
    [POSITIONS]: () => Response.json([position(LUIS, 2), position(ROSA, 15)]),
    [TRACK]: () =>
      Response.json({
        shift_id: shiftIdOf(LUIS),
        status: "open",
        segments: [],
        pending_review_count: 0,
      }),
    ...options.routes,
  });
  const app = await renderApp({
    path: options.path ?? "/operations/live",
    fetch: api.fetch,
    language: options.language,
  });
  await screen.findByText("Luis");
  return { ...app, api };
}

const calls = (requests: { method: string; path: string }[], key: string) =>
  requests.filter((request) => `${request.method} ${request.path.split("?")[0] ?? ""}` === key)
    .length;

afterEach(() => {
  vi.useRealTimers();
});

test("without courier_track.read no position is asked for or shown", async () => {
  const { api } = await openLive({ permissions: ["shift.read"] });
  expect(screen.getByText("Rosa")).toBeDefined();
  expect(calls(api.requests, POSITIONS)).toBe(0);
  expect(calls(api.requests, "GET /api/v1/schedule/")).toBe(0);
  expect(screen.queryByText(/Última posición|Sin posición nueva|Todavía no recibimos/)).toBeNull();
  expect(screen.queryByText(/Punto hueco/)).toBeNull();
});

test("each courier shows the age of its last position; a stale one says so in words", async () => {
  const { api } = await openLive({ permissions: TRACKING });
  const recent = await screen.findByText("Última posición: hace 2 min");
  expect(recent.tagName).toBe("TIME");
  expect(recent.getAttribute("dateTime")).not.toBeNull();
  expect(screen.getByText("Sin posición nueva: hace 15 min")).toBeDefined();
  expect(screen.getByText("Todavía no recibimos su posición.")).toBeDefined();
  expect(
    screen.getByText("Punto hueco y punteado: sin posición nueva en más de 10 min."),
  ).toBeDefined();
  // No courier is focused, so no track is loaded.
  expect(calls(api.requests, TRACK)).toBe(0);
});

test("the exact phone time of a position is plain text, not a hover-only title", async () => {
  await openLive({ permissions: TRACKING });
  const recent = await screen.findByText("Última posición: hace 2 min");
  expect(recent.getAttribute("title")).toBeNull();
  const exact = recent.nextElementSibling;
  expect(exact?.textContent).toMatch(/^\(hora del teléfono: .*\d{1,2}:\d{2}.*\)$/);
  expect(screen.getAllByText(/^\(hora del teléfono: /)).toHaveLength(2);
});

test.each(["es-MX", "en"] as const)("W28 has no axe violations in %s", async (language) => {
  const { container } = await openLive({ permissions: TRACKING, language });
  await screen.findAllByText(/Última posición|Last position/);
  expect(await axe(container)).toHaveNoViolations();
});

// Shapes copied from the demo API responses of 2026-11-25 (only `recorded_at` is made relative).
const REAL_COURIER = "20517eac-19c5-463c-b2d0-0c7c429e3d38";
const REAL_SHIFT = "a7924634-7d99-4815-b539-bbd6b9c21809";

function realShift(): Schemas["Shift"] {
  return {
    id: REAL_SHIFT,
    code: "JOR-0272",
    courier: REAL_COURIER,
    device: "aba35b30-fdb3-481c-912f-c0ec310746ec",
    motorcycle: "e077aed5-4174-493f-ae1d-d791de90f4af",
    motorcycle_code: "M-DEMO-01",
    status: "open",
    opened_at_device: "2026-11-19T01:23:19.877000Z",
    opened_event: "d0d50dfa-82ee-4b2b-97ed-c22125a7de7a",
    odometer_open_km: 15650,
    open_note: "",
    closed_at_device: null,
    closed_event: null,
    odometer_close_km: null,
    close_note: "",
    checks: [
      {
        id: "2aa08139-09a9-4411-834b-31dd5ec71f23",
        item: "ccca743e-311b-4c9a-a351-61c4b9ec25b2",
        item_code: "brakes",
        result: "ok",
        note: "",
      },
    ],
    created_at: "2026-11-19T01:23:02.972308Z",
  };
}

function realPosition(): Schemas["LastPosition"] {
  const recorded = new Date(Date.now() - 2 * 60_000 - 5_000).toISOString();
  return {
    shift_id: REAL_SHIFT,
    shift_code: "JOR-0272",
    courier: REAL_COURIER,
    motorcycle_code: "M-DEMO-01",
    lat: 19.394955,
    lng: -99.171675,
    accuracy_m: 3,
    recorded_at: recorded,
    received_at: "2026-11-25T17:29:52.834203Z",
  };
}

function realUsers() {
  const others = Array.from({ length: 16 }, (_, index) => ({
    id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    display_name: `Persona ${String(index)}`,
    is_courier: index % 2 === 0,
  }));
  return page([
    ...others.slice(0, 8),
    { id: REAL_COURIER, display_name: "Carlos Canul Pech", is_courier: true },
    ...others.slice(8),
  ]);
}

function realRoutes(overrides: FakeApiRoutes = {}): FakeApiRoutes {
  return {
    "GET /api/v1/me/": () => Response.json(makeMe({ permissions: [...TRACKING, "user.lookup"] })),
    "GET /api/v1/shifts/": () => Response.json(page([realShift()])),
    "GET /api/v1/quadrant-assignments/": () => Response.json(page([])),
    "GET /api/v1/quadrants/": () => Response.json(page([])),
    "GET /api/v1/lookups/users/": () => Response.json(realUsers()),
    [POSITIONS]: () => Response.json([realPosition()]),
    ...overrides,
  };
}

test("real API shapes join: the courier's name, its last position and its map dot", async () => {
  const api = createFakeApi(realRoutes());
  await renderApp({ path: "/operations/live", fetch: api.fetch });
  expect(await screen.findByText("Carlos Canul Pech")).toBeDefined();
  expect(await screen.findByText("Última posición: hace 2 min")).toBeDefined();
  expect(screen.queryByText(/Repartidor 1|Todavía no recibimos/)).toBeNull();
  // The legend is drawn only when at least one courier dot is on the map.
  expect(screen.getByText(/Punto lleno/)).toBeDefined();
});

test("a focus check of the session during the first load still ends with name and position", async () => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const api = createFakeApi(
    realRoutes({
      "GET /api/v1/lookups/users/": async () => {
        await held;
        return Response.json(realUsers());
      },
      [POSITIONS]: async () => {
        await held;
        return Response.json([realPosition()]);
      },
    }),
  );
  await renderApp({ path: "/operations/live", fetch: api.fetch });
  await screen.findByText("M-DEMO-01", { exact: false });
  await waitFor(() => {
    expect(calls(api.requests, POSITIONS)).toBeGreaterThan(0);
  });
  const meCalls = calls(api.requests, "GET /api/v1/me/");
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => {
    expect(calls(api.requests, "GET /api/v1/me/")).toBe(meCalls + 1);
  });
  release();
  expect(await screen.findByText("Carlos Canul Pech")).toBeDefined();
  expect(await screen.findByText("Última posición: hace 2 min")).toBeDefined();
});

test("focusing a courier loads that shift's track once and refreshes it every 2 minutes", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const { api } = await openLive({
    permissions: TRACKING,
    path: `/operations/live?courier=${LUIS}`,
  });
  await waitFor(() => {
    expect(calls(api.requests, TRACK)).toBe(1);
  });
  await vi.advanceTimersByTimeAsync(119_000);
  expect(calls(api.requests, TRACK)).toBe(1);
  await vi.advanceTimersByTimeAsync(2_000);
  await waitFor(() => {
    expect(calls(api.requests, TRACK)).toBe(2);
  });
  // Only the focused courier's track is ever asked for.
  expect(api.requests.filter((request) => request.path.includes("/track/"))).toHaveLength(2);
});

test("a failed track read keeps the board and explains the retry", async () => {
  await openLive({
    permissions: TRACKING,
    path: `/operations/live?courier=${LUIS}`,
    routes: { [TRACK]: apiError(500, "server_error") },
  });
  expect(
    await screen.findByText(
      "No pudimos cargar el recorrido de este repartidor. Se reintentará cada 2 minutos.",
    ),
  ).toBeDefined();
  expect(screen.getByText("Última posición: hace 2 min")).toBeDefined();
});

test("a failed positions refetch does not keep a dot fresh: age follows the wall clock", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  let reads = 0;
  await openLive({
    permissions: TRACKING,
    routes: {
      [POSITIONS]: () => {
        reads += 1;
        return reads === 1
          ? Response.json([position(LUIS, 8), position(ROSA, 15)])
          : apiError(500, "server_error");
      },
    },
  });
  expect(await screen.findByText("Última posición: hace 8 min")).toBeDefined();
  await vi.advanceTimersByTimeAsync(180_000);
  expect(await screen.findByText(/Sin posición nueva: hace 11 min/)).toBeDefined();
});

test("the stale threshold follows track_upload_interval_seconds when the rule is readable", async () => {
  const parameter = {
    key: "track_upload_interval_seconds",
    value_type: "integer",
    unit: "seconds",
    min_value: 60,
    max_value: 3600,
    value: 60,
    effective_from: null,
    version_id: null,
    next_change_at: null,
  };
  await openLive({
    permissions: [...TRACKING, "rule_parameter.read"],
    routes: {
      "GET /api/v1/rule-parameters/track_upload_interval_seconds/": () => Response.json(parameter),
    },
  });
  expect(await screen.findByText(/Sin posición nueva: hace 2 min/)).toBeDefined();
  expect(
    screen.getByText("Punto hueco y punteado: sin posición nueva en más de 2 min."),
  ).toBeDefined();
});
