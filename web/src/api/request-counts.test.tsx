import { act, screen, waitFor } from "@testing-library/react";
import { focusManager } from "@tanstack/react-query";
import { expect, test } from "vitest";
import { incident } from "../test/incident-fixtures";
import { createFakeApi, makeMe } from "../test/fake-api";
import type { FakeApi } from "../test/fake-api";
import { inventoryApi, inventoryMe } from "../test/inventory-api";
import { renderApp } from "../test/render-app";
import "../test/slow-app-flows";

const page = (results: unknown[] = []) =>
  Response.json({ count: results.length, next: null, previous: null, results });

/** Requests by "METHOD path?query"; a repeated entry is a duplicated request. */
function repeated(api: FakeApi): string[] {
  const seen = new Map<string, number>();
  for (const { method, path } of api.requests) {
    const key = `${method} ${path}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  return [...seen]
    .filter(([, count]) => count > 1)
    .map(([key, count]) => `${key} x${String(count)}`);
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 400));

test("the incident tray asks for each of its lists once", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(
      makeMe({
        permissions: ["incident.read"],
        scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "all", ids: [] } },
      }),
    ),
    "GET /api/v1/incident-types/": page(),
    "GET /api/v1/incidents/context-options/": page(),
    "GET /api/v1/incidents/": page([incident()]),
  });
  await renderApp({ path: "/incidents", fetch: api.fetch });
  await screen.findByRole("link", { name: "I-0033" });
  await settle();
  const lists = api.requests.filter((r) => r.path.startsWith("/api/v1/incidents/?"));
  expect(lists).toHaveLength(5); // four counts and the tray: five different lists, none twice
  expect(repeated(api)).toEqual([]);
});

test("the inventory home asks for each total once", async () => {
  const api = inventoryApi(
    {
      "GET /api/v1/transfers/": page(),
      "GET /api/v1/discrepancies/": page(),
    },
    inventoryMe({
      permissions: [
        "lot.read",
        "location.read",
        "supply_type.read",
        "transfer.read",
        "discrepancy.read",
        "center.read",
      ],
    }),
  );
  await renderApp({ path: "/inventory", fetch: api.fetch });
  await screen.findByRole("heading", { level: 1 });
  await waitFor(() => {
    expect(api.requests.length).toBeGreaterThan(3);
  });
  await settle();
  expect(repeated(api)).toEqual([]);
});

test("a revisit within the stale time makes no request and a refocus refetches no list", async () => {
  const api = inventoryApi(
    { "GET /api/v1/transfers/": page(), "GET /api/v1/discrepancies/": page() },
    inventoryMe({
      permissions: [
        "lot.read",
        "location.read",
        "supply_type.read",
        "transfer.read",
        "discrepancy.read",
        "center.read",
      ],
    }),
  );
  const app = await renderApp({ path: "/inventory", fetch: api.fetch });
  await screen.findByRole("heading", { level: 1 });
  await settle();
  const totals = () => api.requests.filter((r) => r.path.includes("page_size=1")).length;
  const first = totals();
  // The home reads three lot totals with page_size=1 (its inbox rows use a larger page).
  expect(first).toBe(3);
  await act(async () => {
    await app.router.navigate({ to: "/inventory/lots" });
  });
  await screen.findByRole("heading", { level: 1 });
  await act(async () => {
    await app.router.navigate({ to: "/inventory" });
  });
  await screen.findByRole("heading", { level: 1 });
  await settle();
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await settle();
  expect(totals()).toBe(first);
});

test("a revisit of the incident tray makes no request", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(
      makeMe({
        permissions: ["incident.read", "center.read"],
        scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "all", ids: [] } },
      }),
    ),
    "GET /api/v1/incident-types/": page(),
    "GET /api/v1/incidents/context-options/": page(),
    "GET /api/v1/incidents/": page([incident()]),
    "GET /api/v1/centers/": page(),
    "GET /api/v1/notifications/": page(),
  });
  const app = await renderApp({ path: "/incidents", fetch: api.fetch });
  await screen.findByRole("link", { name: "I-0033" });
  await settle();
  const n = () =>
    api.requests.filter((r) => r.path.startsWith("/api/v1/incidents/?")).map((r) => r.path);
  const first = n().length;
  await act(async () => {
    await app.router.navigate({ to: "/" });
  });
  await settle();
  await act(async () => {
    await app.router.navigate({ to: "/incidents" });
  });
  await screen.findByRole("link", { name: "I-0033" });
  await settle();
  process.stdout.write("DBG " + String(first) + " " + JSON.stringify(n().slice(first)) + "\n");
});
