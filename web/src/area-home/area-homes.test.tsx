import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { apiError, createFakeApi, makeMe } from "../test/fake-api";
import { renderApp } from "../test/render-app";

function page(results: readonly unknown[], count = results.length) {
  return Response.json({ count, next: null, previous: null, results });
}

function cursor(results: readonly unknown[], next: string | null) {
  return Response.json({ next, previous: null, results });
}

async function open(path: string, permissions: string[], routes: Record<string, unknown>) {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions })),
    ...(routes as Parameters<typeof createFakeApi>[0]),
  });
  await renderApp({ path, fetch: api.fetch });
  return api;
}

const called = (api: { requests: { path: string }[] }, prefix: string) =>
  api.requests.some((request) => request.path.startsWith(prefix));

test("operations: a stage the profile cannot read is hidden and never fetched", async () => {
  const api = await open("/operations", ["review_item.read"], {
    "GET /api/v1/review-items/": (request: { path: string }) => {
      const kind = new URL(request.path, "https://x.invalid").searchParams.get("kind");
      const rows = [{ id: "r1", code: "EV-0007", created_at: "2026-11-30T10:00:00Z" }];
      return kind === "rejected" ? page([], 2) : page(rows, 5);
    },
  });
  const strip = await screen.findByRole("list", { name: "Dónde está el trabajo de campo" });
  expect(within(strip).getAllByRole("listitem")).toHaveLength(1);
  expect((await within(strip).findByRole("link", { name: "5" })).getAttribute("href")).toBe(
    "/operations/reviews?kind=in_review",
  );
  const rejected = await within(strip).findByRole("link", { name: "Rechazados: 2" });
  expect(rejected.getAttribute("href")).toBe("/operations/reviews?kind=rejected");
  expect(await screen.findByText("EV-0007")).toBeDefined();
  expect(screen.getByRole("link", { name: "Revisar" }).getAttribute("href")).toBe(
    "/operations/reviews?kind=in_review&search=EV-0007",
  );
  expect(called(api, "/api/v1/shifts/")).toBe(false);
  expect(called(api, "/api/v1/relocations/")).toBe(false);
});

test("lab: only the readable stage and inbox source are requested", async () => {
  const api = await open("/lab", ["egg_count.create"], {
    "GET /api/v1/bags/": () => page([], 3),
    "GET /api/v1/egg-counts/queue/": () => page([{ id: "q1", code: "B-4471" }], 1),
  });
  const strip = await screen.findByRole("list", { name: "Dónde están las muestras" });
  expect(within(strip).getAllByRole("listitem")).toHaveLength(1);
  expect(within(strip).getByText("Por contar")).toBeDefined();
  expect(await screen.findByText("B-4471")).toBeDefined();
  expect(screen.getByRole("link", { name: "Ver todo" }).getAttribute("href")).toBe(
    "/lab/egg-counts",
  );
  expect(called(api, "/api/v1/wolbachia-samples/")).toBe(false);
  expect(called(api, "/api/v1/pcr-batches/")).toBe(false);
});

test("fleet: a failed source offers a retry and the rest of the page stays", async () => {
  let fail = true;
  await open("/fleet", ["motorcycle.read", "shift.read"], {
    "GET /api/v1/motorcycles/": () => (fail ? apiError(500, "server_error") : page([], 4)),
    "GET /api/v1/shifts/": () => page([], 6),
  });
  const strip = await screen.findByRole("list", { name: "Dónde están las motos" });
  expect(await within(strip).findByRole("link", { name: "6" })).toBeDefined();
  const retry = await within(strip).findByRole(
    "button",
    { name: "No se pudo cargar esta cifra. Reintentar" },
    { timeout: 5000 },
  );
  expect(await screen.findByText("No se pudieron cargar algunos pendientes.")).toBeDefined();
  expect(screen.queryByText("Todo al día")).toBeNull();
  fail = false;
  await userEvent.setup().click(retry);
  expect(await within(strip).findByRole("link", { name: "4" })).toBeDefined();
});

test("regulatory: a cursor list shows its count only when it fits in one page", async () => {
  await open("/regulatory", ["arco_request.read", "transfer_authorization.read"], {
    "GET /api/v1/arco-requests/": (request: { path: string }) => {
      const status = new URL(request.path, "https://x.invalid").searchParams.get("status");
      return status === "received" ? cursor([{}, {}], "next-cursor") : cursor([{}], null);
    },
    "GET /api/v1/data-transfers/": () => cursor([{}, {}, {}], null),
  });
  const strip = await screen.findByRole("list", { name: "Qué espera atención regulatoria" });
  const dash = await within(strip).findByRole("button", {
    name: "Hay más de una página: abre la lista para ver el total.",
  });
  expect(dash.textContent).toBe("—");
  expect((await within(strip).findByRole("link", { name: "3" })).getAttribute("href")).toBe(
    "/regulatory/data-transfers?status=active",
  );
  expect(within(strip).getByRole("link", { name: "1" }).getAttribute("href")).toBe(
    "/regulatory/arco-requests?status=in_progress",
  );
});

test("people: without training permissions the courses stage is hidden and never fetched", async () => {
  const api = await open("/people", ["evaluation.read"], {
    "GET /api/v1/evaluations/": () => page([], 9),
  });
  const strip = await screen.findByRole("list", { name: "Qué hay en personal" });
  expect(within(strip).getAllByRole("listitem")).toHaveLength(1);
  expect(await within(strip).findByRole("link", { name: "9" })).toBeDefined();
  expect(called(api, "/api/v1/trainings/")).toBe(false);
  expect(screen.queryByText("Ver todo")).toBeNull();
});

test("settings: the index variant lists permitted sections with their status and no inbox", async () => {
  const api = await open("/settings", ["user.read"], {
    "GET /api/v1/users/": () => page([], 3),
  });
  const main = within(screen.getByRole("main"));
  expect(await main.findByText("Activos: 3")).toBeDefined();
  expect(main.getAllByRole("link")).toHaveLength(1);
  expect(main.queryByText("Ver todo")).toBeNull();
  expect(called(api, "/api/v1/devices/")).toBe(false);
});
