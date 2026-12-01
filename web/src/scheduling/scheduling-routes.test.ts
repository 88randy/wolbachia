import { createMemoryHistory } from "@tanstack/react-router";
import { expect, test } from "vitest";
import { createWebApiClient } from "../api/create-web-api-client";
import { createAppQueryClient } from "../api/query-client";
import { createAppRouter } from "../router/router";
import { createFakeApi, makeMe } from "../test/fake-api";
import { TUTORIAL_ROUTES } from "../tutorials/tutorial-routes";

test.each([
  ["/scheduling/assignments", "/quadrants/assignments", "scheduleWeek"],
  ["/scheduling/plan", "/quadrants/schedule", "scheduleWeek"],
  ["/scheduling/risk", "/quadrants/risk", "scheduleWeek"],
  ["/scheduling/risk/import", "/quadrants/risk/import", "importRisk"],
])("%s redirects to %s with its search and tutorial", async (legacy, canonical, tutorial) => {
  const api = createFakeApi({
    "GET /api/v1/me/": () =>
      Response.json(makeMe({ permissions: ["schedule.read", "risk_import.apply"] })),
  });
  const client = createWebApiClient({ apiBaseUrl: "/api/v1" }, { fetch: api.fetch });
  const queryClient = createAppQueryClient({ retry: false });
  const router = createAppRouter({
    client,
    queryClient,
    history: createMemoryHistory({ initialEntries: [`${legacy}?week=2026-11-09&code=001&page=2`] }),
  });
  await router.load();
  expect(router.state.location.pathname).toBe(canonical);
  expect(router.state.location.search).toEqual({ week: "2026-11-09", code: "001", page: "2" });
  expect(TUTORIAL_ROUTES[canonical]).toBe(tutorial);
  expect(TUTORIAL_ROUTES[legacy]).toBeUndefined();
  queryClient.clear();
});
