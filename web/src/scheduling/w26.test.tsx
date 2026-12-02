import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import type { Schemas } from "@wolbachia/api-client";
import { apiError, createFakeApi, makeMe } from "../test/fake-api";
import { pinToday } from "../test/pin-today";
import { renderApp } from "../test/render-app";
import { groupByQuadrant } from "./group-tasks";
import { centerStorageKey, readCenter, writeCenter } from "../centers/center-selection";

pinToday();
const WEEK = "2026-11-09";
const COURIER = "00000000-0000-4000-8000-000000000001";
const DESTINATION = "00000000-0000-4000-8000-000000000002";
const QUADRANT = "00000000-0000-4000-8000-000000000003";
const SCOPE: ReturnType<typeof makeMe>["scope"] = {
  centers: { mode: "all", ids: [] },
  quadrants: { mode: "all", ids: [] },
};
const pageOf = <T,>(results: T[], count = results.length) => ({
  results,
  count,
  next: null,
  previous: null,
});
function task(overrides: Partial<Schemas["Task"]> = {}): Schemas["Task"] {
  return {
    id: "00000000-0000-4000-8000-000000000004",
    code: `OV-001:check:${WEEK}`,
    point: "00000000-0000-4000-8000-000000000005",
    organization_id: "org",
    center_id: "center",
    quadrant_id: QUADRANT,
    action: "check",
    date: WEEK,
    courier: COURIER,
    revision: 1,
    load: 1,
    target: 40,
    category: "high",
    source: "official_import",
    origin: "import-id",
    protocol: "Protocol 2026",
    is_completed: false,
    blockers: [],
    ...overrides,
  };
}
function fixture() {
  const api = createFakeApi({
    "GET /api/v1/me/": () =>
      Response.json(
        makeMe({
          permissions: ["schedule.read", "schedule.manage", "user.lookup", "quadrant.lookup"],
          scope: SCOPE,
        }),
      ),
    "GET /api/v1/schedule/": ({ path }) => {
      const query = new URL(path, "https://example.org").searchParams;
      const rows = query.get("day") === WEEK ? [task()] : [];
      return Response.json({
        ...pageOf(rows),
        revision: 4,
        target: 40,
        load: rows.length ? [{ courier: COURIER, load: 1 }] : [],
      });
    },
    "GET /api/v1/lookups/users/": () =>
      Response.json(
        pageOf([
          { id: COURIER, display_name: "Courier A", is_courier: true },
          { id: DESTINATION, display_name: "Courier B", is_courier: true },
        ]),
      ),
    "GET /api/v1/lookups/quadrants/": () => Response.json(pageOf([{ id: QUADRANT, code: "C-01" }])),
    "GET /api/v1/centers/": () => Response.json(pageOf([])),
  });
  return api;
}
const PATH = `/quadrants/schedule?week=${WEEK}&day=${WEEK}&courier=${COURIER}`;

test("W26 opens the required route and keeps task paging and filters on the server", async () => {
  const api = fixture();
  api.setRoute("GET /api/v1/schedule/", ({ path }) => {
    const query = new URL(path, "https://example.org").searchParams;
    const rows = query.get("day") === WEEK ? [task()] : [];
    return Response.json({
      ...pageOf(rows, rows.length ? 26 : 0),
      revision: 4,
      target: 40,
      load: rows.length ? [{ courier: COURIER, load: 26 }] : [],
    });
  });
  const app = await renderApp({
    path: `${PATH}&quadrant=${QUADRANT}`,
    fetch: api.fetch,
    language: "en",
  });
  await screen.findByRole("heading", { name: /Schedule for week/ });
  const next = await screen.findByRole("button", { name: "Next" });
  await userEvent.click(next);
  await waitFor(() => {
    expect(
      api.requests.some(({ path }) => {
        const query = new URL(path, "https://example.org").searchParams;
        return (
          query.get("page") === "2" &&
          query.get("quadrant") === QUADRANT &&
          query.get("courier") === COURIER
        );
      }),
    ).toBe(true);
  });
  expect(app.router.state.location.search).toMatchObject({ page: "2", quadrant: QUADRANT });
});

test("W26 reports a failed day read and retries without losing the selected courier", async () => {
  const api = fixture();
  const original = api.fetch;
  let hasFailed = true;
  const fetch = (request: Request) => {
    if (new URL(request.url).searchParams.get("page_size") === "25" && hasFailed) {
      return Promise.resolve(apiError(500, "server_error"));
    }
    return original(request);
  };
  await renderApp({ path: PATH, fetch, language: "en" });
  const retry = await screen.findByRole("button", { name: "Try again" });
  hasFailed = false;
  await userEvent.click(retry);
  await screen.findByText("C-01");
});

test("W26 refreshes current ownership on 409, preserves destination and requires an explicit retry", async () => {
  const api = fixture();
  let revision = 4;
  let owner = COURIER;
  let writes = 0;
  api.setRoute("GET /api/v1/schedule/", ({ path }) => {
    const query = new URL(path, "https://example.org").searchParams;
    const matches =
      (query.has("code") || query.get("day") === WEEK) &&
      (!query.get("courier") || query.get("courier") === owner);
    const rows = matches ? [task({ courier: owner, revision })] : [];
    return Response.json({
      ...pageOf(rows),
      revision,
      target: 40,
      load: query.get("day") === WEEK ? [{ courier: owner, load: 1 }] : [],
    });
  });
  api.setRoute("POST /api/v1/schedule/reassign-pending/", ({ body }) => {
    writes += 1;
    if (writes === 1) {
      revision = 5;
      owner = DESTINATION;
      return apiError(409, "stale_revision");
    }
    expect(body).toMatchObject({ expected_revision: 5, courier: DESTINATION });
    return Response.json({ reassigned: 1, revision: 6 });
  });
  await renderApp({
    path: `/quadrants/schedule?week=${WEEK}&day=${WEEK}`,
    fetch: api.fetch,
    language: "en",
  });
  const picker = await screen.findByRole("combobox", { name: "Pass them to" });
  await userEvent.click(picker);
  await userEvent.click(await screen.findByRole("option", { name: /Courier B/ }));
  await userEvent.click(screen.getByRole("button", { name: /Reassign.*1/ }));
  const dialog = await screen.findByRole("dialog");
  await userEvent.click(within(dialog).getByRole("button", { name: "Yes, reassign" }));
  await screen.findByText(/Current ownership/);
  expect(screen.getAllByText(/Ownership changed\. Review each task/)).toHaveLength(1);
  expect(screen.queryByText(/Someone else made a change/)).toBeNull();
  const notice = screen.getByText("Current ownership").closest('[role="status"]');
  expect(notice?.querySelector('[role="status"]')).toBeNull();
  expect(screen.getByRole("combobox", { name: "Pass them to" }).textContent).toContain("Courier B");
  expect(writes).toBe(1);
  await waitFor(() => {
    expect(screen.getByText(/OV-001:check/)).toBeDefined();
  });
});

test("W26 hides management controls when /me grants read only", async () => {
  const api = fixture();
  api.setRoute("GET /api/v1/me/", () =>
    Response.json(
      makeMe({ permissions: ["schedule.read", "user.lookup", "quadrant.lookup"], scope: SCOPE }),
    ),
  );
  await renderApp({ path: PATH, fetch: api.fetch, language: "en" });
  await screen.findByText("C-01");
  expect(screen.queryByRole("combobox", { name: "Pass them to" })).toBeNull();
  expect(screen.queryByRole("button", { name: /Build the week/ })).toBeNull();
});

test("W25-W27 deny an explicit empty scope before reading domain data", async () => {
  const api = fixture();
  api.setRoute("GET /api/v1/me/", () =>
    Response.json(
      makeMe({
        permissions: ["schedule.read", "schedule.manage"],
        scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "selected", ids: [] } },
      }),
    ),
  );
  const app = await renderApp({ path: PATH, fetch: api.fetch, language: "en" });
  await screen.findByRole("heading", { name: "You don't have access to this section" });
  expect(api.requests.filter(({ path }) => path.startsWith("/api/v1/schedule/"))).toHaveLength(0);
  await act(() => app.router.navigate({ to: "/quadrants/assignments" }));
  await screen.findByRole("heading", { name: "You don't have access to this section" });
});

test("W26 preserves highest-risk-first summaries and counts completed work without making it pending", () => {
  const groups = groupByQuadrant([
    task({ quadrant_id: "C-01", category: "low" }),
    task({ quadrant_id: "C-02", category: "high", is_completed: true }),
    task({ quadrant_id: "C-03", category: null }),
  ]);
  expect(groups.map(({ quadrant }) => quadrant)).toEqual(["C-02", "C-01", "C-03"]);
  expect(groups[0]).toMatchObject({
    done: 1,
    total: 1,
    source: "official_import",
    protocol: "Protocol 2026",
  });
});

test.each(["url", "shell", "selected-shell"])(
  "W26 clears the unsupported %s center filter through an explicit recovery action",
  async (source) => {
    const api = fixture();
    const key = centerStorageKey(makeMe());
    if (source === "selected-shell") {
      api.setRoute("GET /api/v1/me/", () =>
        Response.json(
          makeMe({
            permissions: ["schedule.read", "schedule.manage", "user.lookup", "quadrant.lookup"],
            scope: { ...SCOPE, centers: { mode: "selected", ids: ["center-a", "center-b"] } },
          }),
        ),
      );
    }
    if (source !== "url") writeCenter(key, "center-a");
    try {
      const app = await renderApp({
        path: source === "url" ? `${PATH}&center=center-a` : PATH,
        fetch: api.fetch,
        language: "en",
      });
      await screen.findByRole("button", { name: "View all my centers" });
      expect(api.requests.filter(({ path }) => path.startsWith("/api/v1/schedule/"))).toHaveLength(
        0,
      );
      const generate = screen.getByRole("button", { name: /Build the week/ });
      expect(generate.getAttribute("aria-disabled")).toBe("true");
      expect(generate.getAttribute("aria-description")).toBeTruthy();
      await userEvent.click(generate);
      expect(screen.queryByRole("dialog")).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: "View all my centers" }));
      await screen.findByText("C-01");
      expect(readCenter(key)).toBe("");
      expect(app.router.state.location.search["center"]).toBeUndefined();
      expect(
        screen.getByRole("button", { name: /Build the week/ }).getAttribute("aria-disabled"),
      ).not.toBe("true");
    } finally {
      act(() => {
        writeCenter(key, "");
      });
    }
  },
);

test("W26 explains why completed tasks cannot be reassigned", async () => {
  const api = fixture();
  api.setRoute("GET /api/v1/schedule/", ({ path }) => {
    const query = new URL(path, "https://example.org").searchParams;
    return Response.json({
      ...pageOf(query.get("day") === WEEK ? [task({ is_completed: true })] : []),
      revision: 4,
      target: 40,
      load: [],
    });
  });
  await renderApp({ path: PATH, fetch: api.fetch, language: "en" });
  await screen.findByText(/No tasks remain pending in this selection/);
  expect(screen.getByRole("button", { name: "Reassign points (0)" }).hasAttribute("disabled")).toBe(
    true,
  );
});
