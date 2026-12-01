import { describe, expect, test } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { createWebApiClient } from "../api/create-web-api-client";
import { createFakeApi, makeMe } from "../test/fake-api";
import { signInForTest } from "../test/sign-in-for-test";
import { currentRevision } from "../session/session-revision";
import { sessionIdentityOf } from "../session/org-scoped-query";
import { pinToday } from "../test/pin-today";
import { drillCountsOptions, drillReadingsOptions } from "./drilldown-query";

pinToday();
describe("W53 drill-down filters", () => {
  test("reading and bag counts retain the chosen epi week and point on the server", async () => {
    const api = createFakeApi({
      "GET /api/v1/readings/": Response.json({ count: 0, next: null, previous: null, results: [] }),
      "GET /api/v1/egg-counts/": Response.json({
        count: 0,
        next: null,
        previous: null,
        results: [],
      }),
    });
    const queryClient = new QueryClient();
    const me = makeMe();
    signInForTest(queryClient, me);
    const scope = {
      client: createWebApiClient({ apiBaseUrl: "/api/v1" }, { fetch: api.fetch }),
      identity: { ...sessionIdentityOf(me, currentRevision(), true), activeCenter: "other-center" },
    };
    const reading = drillReadingsOptions(scope, { point: "point-id", week: "2026-W46", page: 2 });
    const counts = drillCountsOptions(scope, {
      point: "point-id",
      week: "2026-W46",
      code: "B-4471",
      page: 1,
    });
    await queryClient.query(reading);
    await queryClient.query(counts);
    expect(api.requests[0]?.path).toContain("week=2026-W46");
    expect(api.requests[0]?.path).toContain("point=point-id");
    expect(api.requests[0]?.path).toContain("page=2");
    expect(api.requests[1]?.path).toContain("code=B-4471");
    expect(api.requests[1]?.path).toContain("week=2026-W46");
    expect(api.requests[1]?.path).toContain("ordering=-created_at");
    expect(api.requests[1]?.path).not.toContain("other-center");
  });
});
