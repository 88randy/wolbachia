import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { Schemas } from "@wolbachia/api-client";
import type { Locale } from "@wolbachia/i18n";
import { afterEach, expect, test, vi } from "vitest";
import { createFakeApi, makeMe } from "../test/fake-api";
import { renderApp } from "../test/render-app";

const COURIER = "00000000-0000-4000-8000-000000000001";
const DATE = "2026-11-30";
const pageOf = <T,>(results: T[]) => ({
  count: results.length,
  next: null,
  previous: null,
  results,
});

function task(isCompleted = false): Schemas["Task"] {
  return {
    id: "00000000-0000-4000-8000-000000000002",
    code: `OV-388:check:${DATE}`,
    point: "00000000-0000-4000-8000-000000000003",
    organization_id: "00000000-0000-4000-8000-000000000004",
    center_id: "00000000-0000-4000-8000-000000000005",
    quadrant_id: "00000000-0000-4000-8000-000000000006",
    action: "check",
    date: DATE,
    courier: COURIER,
    revision: 1,
    load: 1,
    target: 40,
    category: "high",
    source: null,
    origin: null,
    protocol: null,
    is_completed: isCompleted,
    blockers: [],
  };
}

function openTaskPage(path: string, language: Locale) {
  let isCompleted = false;
  const api = createFakeApi({
    "GET /api/v1/me/": () =>
      Response.json(
        makeMe({
          permissions: ["shift.read", "schedule.read"],
          scope: {
            centers: { mode: "all", ids: [] },
            quadrants: { mode: "all", ids: [] },
          },
        }),
      ),
    "GET /api/v1/schedule/": (request) => {
      const day = new URL(request.path, "https://example.org").searchParams.get("day");
      const rows = day === null || day === DATE ? [task(isCompleted)] : [];
      return Response.json({
        ...pageOf(rows),
        revision: 1,
        target: 40,
        load: rows.length === 0 ? [] : [{ courier: COURIER, load: isCompleted ? 0 : 1 }],
      });
    },
    "GET /api/v1/shifts/": () =>
      Response.json(
        pageOf([
          {
            id: COURIER,
            code: "JOR-388",
            courier: COURIER,
            device: COURIER,
            motorcycle: COURIER,
            motorcycle_code: "M-388",
            status: "open",
            opened_at_device: `${DATE}T06:00:00Z`,
            opened_event: COURIER,
            odometer_open_km: 100,
            open_note: "",
            closed_at_device: null,
            closed_event: null,
            odometer_close_km: null,
            close_note: "",
            checks: [],
            created_at: `${DATE}T06:00:00Z`,
          } satisfies Schemas["Shift"],
        ]),
      ),
    "GET /api/v1/quadrant-assignments/": () => Response.json(pageOf([])),
    "GET /api/v1/quadrants/": () => Response.json(pageOf([])),
    "GET /api/v1/lookups/quadrants/": () => Response.json(pageOf([])),
    "GET /api/v1/lookups/users/": () =>
      Response.json(pageOf([{ id: COURIER, display_name: "Courier 388", is_courier: true }])),
  });
  return {
    api,
    render: () => renderApp({ path, language, fetch: api.fetch }),
    complete: () => {
      isCompleted = true;
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

test("the plan renders five elapsed hours in Spanish", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${DATE}T11:00:00Z`));
  const page = openTaskPage(
    `/scheduling/plan?week=${DATE}&day=${DATE}&courier=${COURIER}`,
    "es-MX",
  );
  await page.render();
  expect(await screen.findByText("Atrasada 5 h")).toBeDefined();
});

test("the live view renders 49 hours as two days with a task column in English", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T07:00:00Z"));
  const page = openTaskPage("/operations/live", "en");
  await page.render();
  expect(await screen.findByText("Overdue 2 days")).toBeDefined();
  expect(screen.getByRole("columnheader", { name: "Task" })).toBeDefined();
  expect(screen.queryByRole("region", { name: "Filters" })).toBeNull();
});

test("the live counter updates with the clock and disappears after completion", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(new Date("2026-12-02T06:59:30Z"));
  const page = openTaskPage("/operations/live", "es-MX");
  const app = await page.render();
  expect(await screen.findByText("Atrasada 2 días")).toBeDefined();
  vi.setSystemTime(new Date("2026-12-03T05:59:30Z"));
  act(() => {
    vi.advanceTimersByTime(30_000);
  });
  expect(screen.getByText("Atrasada 3 días")).toBeDefined();
  page.complete();
  await act(async () => {
    await app.queryClient.invalidateQueries();
  });
  await waitFor(() => {
    expect(screen.queryByText(/Atrasada/)).toBeNull();
  });
});

test("live task pagination asks only for the page the supervisor opens and supports Back", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${DATE}T11:00:00Z`));
  const page = openTaskPage("/operations/live", "es-MX");
  page.api.setRoute("GET /api/v1/schedule/", (request) => {
    const currentPage = new URL(request.path, "https://example.org").searchParams.get("page");
    const rows =
      currentPage === "2"
        ? [{ ...task(), code: "OV-SECOND-PAGE" }]
        : Array.from({ length: 10 }, (_, index) => ({
            ...task(),
            id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
            code: `OV-FIRST-${String(index)}`,
          }));
    return Response.json({
      count: 11,
      next: currentPage === "2" ? null : "?page=2",
      previous: currentPage === "2" ? "?page=1" : null,
      results: rows,
      revision: 1,
      target: 40,
      load: [],
    });
  });
  const app = await page.render();
  expect(await screen.findByText("OV-FIRST-0")).toBeDefined();
  expect(page.api.requests.some((request) => request.path.includes("page=2"))).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  expect(await screen.findByText("OV-SECOND-PAGE")).toBeDefined();
  act(() => {
    app.router.history.back();
  });
  expect(await screen.findByText("OV-FIRST-0")).toBeDefined();
});
