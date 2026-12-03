import type { Schemas } from "@wolbachia/api-client";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { createFakeApi, makeMe } from "../../test/fake-api";
import { pinToday } from "../../test/pin-today";
import { renderApp } from "../../test/render-app";

pinToday();
const CENTER = "00000000-0000-4000-8000-000000000169";
const CLOCK = "2026-11-04T12:00:00Z";
const SAMPLE: Schemas["SampleSnapshot"] = {
  id: CENTER,
  code: "WB-169-01",
  event_id: CENTER,
  origin_snapshot: {},
  other_text: "",
  center_id: CENTER,
  quadrant_id: null,
  reading_id: null,
  bag_code: null,
  lot_id: CENTER,
  release_id: null,
  method_version_id: CENTER,
  method: {
    id: CENTER,
    method_id: CENTER,
    revision: 1,
    name: "Assay 169",
    procedure: "Synthetic assay",
    reference: "Synthetic reference",
    effective_from: CLOCK,
    content_hash: "synthetic-content",
  },
  location: {},
  source_provenance: {},
  device_time: CLOCK,
  server_received_at: CLOCK,
  collector_id: "",
  created_at: CLOCK,
  voided: false,
  voided_at: null,
  voided_by_name: null,
  void_reason_code: null,
  void_reason: null,
  receipt: null,
  attempts: [],
  selected_valid_result: null,
  result_status: "missing",
  numerator_eligible: false,
  denominator_eligible: false,
};
const ME = makeMe({
  permissions: ["analytics.wolbachia.read", "sample.read"],
  scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "all", ids: [] } },
});
function page(results: Schemas["SampleSnapshot"][], count = results.length) {
  return Response.json({ count, next: null, previous: null, results });
}

test("an explicit voided cohort labels its records and retains the cohort when paging on the server", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(ME),
    "GET /api/v1/wolbachia-samples/": ({ path }) => {
      const currentPage = new URL(path, "http://localhost").searchParams.get("page");
      return page(
        [{ ...SAMPLE, code: currentPage === "2" ? "WB-169-02" : SAMPLE.code, voided: true }],
        26,
      );
    },
  });
  await renderApp({
    path: `/samples?dashboard=prevalence&cohort_status=voided&date_from=2026-11-02&date_to=2026-11-08&center=${CENTER}`,
    language: "en",
    fetch: api.fetch,
  });
  const table = await screen.findByRole("table", { name: "Prevalence samples" });
  const code = await within(table).findByText(SAMPLE.code);
  expect(code.classList.contains("line-through")).toBe(true);
  expect(within(table).getByText("Voided")).toBeDefined();
  expect(screen.queryByRole("switch", { name: "Include voided" })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("WB-169-02");
  const request = api.requests.find(({ path }) => path.includes("page=2"));
  const params = new URL(request?.path ?? "", "http://localhost").searchParams;
  expect(params.get("cohort_status")).toBe("voided");
  expect(params.get("date_from")).toBe("2026-11-02");
  expect(params.get("date_to")).toBe("2026-11-08");
  expect(params.get("center")).toBe(CENTER);
});

test("sample details return keyboard focus and scope loss removes their rows and local detail", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(ME),
    "GET /api/v1/wolbachia-samples/": page([SAMPLE]),
  });
  const app = await renderApp({
    path: `/dashboards/prevalence/samples?cohort_status=unreceived&date_from=2026-11-02&date_to=2026-11-08&center=${CENTER}`,
    language: "en",
    fetch: api.fetch,
  });
  const opener = await screen.findByRole("link", { name: SAMPLE.code });
  opener.focus();
  await userEvent.keyboard("{Enter}");
  expect(await screen.findByRole("dialog")).toBeDefined();
  await userEvent.keyboard("{Escape}");
  // The row re-renders with the URL; focus returns to its (current) code link.
  await waitFor(() => {
    expect(document.activeElement).toBe(screen.getByRole("link", { name: SAMPLE.code }));
  });
  await userEvent.keyboard("{Enter}");
  expect(await screen.findByRole("dialog")).toBeDefined();
  api.setRoute("GET /api/v1/wolbachia-samples/", page([]));
  api.setRoute(
    "GET /api/v1/me/",
    Response.json({
      ...ME,
      scope: {
        centers: { mode: "selected", ids: [] },
        quadrants: { mode: "all", ids: [] },
      },
    }),
  );
  await act(async () => {
    await app.queryClient.refetchQueries({ queryKey: ["me"] });
  });
  await waitFor(() => {
    expect(screen.queryByRole("link", { name: SAMPLE.code })).toBeNull();
  });
  // The panel keeps only the code the URL carries: the sample's facts are gone.
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText(/not on the current page/)).toBeDefined();
});

test("a direct visit without a period asks for one and sends no request", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(ME),
    "GET /api/v1/wolbachia-samples/": page([SAMPLE]),
  });
  await renderApp({
    path: "/dashboards/prevalence/samples?cohort_status=positive",
    language: "en",
    fetch: api.fetch,
  });
  await screen.findByText(/Choose a period/);
  expect(screen.queryByRole("table", { name: "Prevalence samples" })).toBeNull();
  expect(api.requests.some(({ path }) => path.includes("wolbachia-samples"))).toBe(false);
});

test("the period and dashboard are not removable and the 366-day rule is a readable error", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(ME),
    "GET /api/v1/wolbachia-samples/": () =>
      Response.json(
        {
          code: "validation_error",
          detail: "x",
          fields: { date_to: [{ code: "range_too_long", params: {} }] },
        },
        { status: 400 },
      ),
  });
  await renderApp({
    path: "/dashboards/prevalence/samples?dashboard=prevalence&date_from=2020-01-01&date_to=2026-11-08",
    language: "en",
    fetch: api.fetch,
  });
  await screen.findByText(/maximum is 366 days/);
  const chips = screen.getByRole("list", { name: "Active filters" });
  expect(within(chips).getAllByText(/Period/)).toHaveLength(2);
  expect(within(chips).queryByRole("button")).toBeNull();
  expect(within(chips).queryByText(/Prevalence samples/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
});

test("an old /samples bookmark redirects under its dashboard and keeps the query string", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(ME),
    "GET /api/v1/wolbachia-samples/": page([SAMPLE]),
  });
  const app = await renderApp({
    path: `/samples?dashboard=prevalence&cohort_status=positive&date_from=2026-11-02&date_to=2026-11-08&center=${CENTER}`,
    language: "en",
    fetch: api.fetch,
  });
  await screen.findByRole("table", { name: "Prevalence samples" });
  expect(app.router.state.location.pathname).toBe("/dashboards/prevalence/samples");
  expect(app.router.state.location.search).toEqual({
    dashboard: "prevalence",
    cohort_status: "positive",
    date_from: "2026-11-02",
    date_to: "2026-11-08",
    center: CENTER,
  });
  // `replace`: Back does not bounce through the old address.
  expect(app.router.history.length).toBe(1);
});
