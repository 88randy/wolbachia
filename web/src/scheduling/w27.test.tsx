import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { ME_QUERY_KEY } from "../session/me-query";
import { apiError, FAKE_IDENTITY } from "../test/fake-api";
import { pinToday } from "../test/pin-today";
import { renderApp } from "../test/render-app";
import { IMPORT_ID, preview, riskApi, RISK_WEEK } from "./w27-fixtures";

pinToday();
const IMPORT_WEEK = "2026-11-23";
const IMPORT_PATH = `/quadrants/risk/import?week=${IMPORT_WEEK}`;

async function openPreview(api: ReturnType<typeof riskApi>) {
  const app = await renderApp({ path: IMPORT_PATH, fetch: api.fetch, language: "en" });
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Next" }));
  await user.upload(
    screen.getByLabelText("CSV file"),
    new File(["block_code,category,protocol\nMZ-158,high,Protocol 158"], "risk.csv", {
      type: "text/csv",
    }),
  );
  await user.click(screen.getByRole("button", { name: "See preview" }));
  await screen.findByRole("heading", { name: "Review before applying" });
  return { ...app, user };
}

test("W27 preview keeps the URL week and applies the same import identity on explicit retry", async () => {
  const api = riskApi(preview({ week_start: "2026-11-16" }));
  let attempts = 0;
  api.setRoute(`POST /api/v1/risk-category-imports/${IMPORT_ID}/apply/`, () => {
    attempts += 1;
    return attempts === 1
      ? apiError(500, "server_error")
      : Response.json({
          id: "application-id",
          risk_import: IMPORT_ID,
          applied_at: "2026-11-09T12:00:00Z",
          applied_by: "author-id",
        });
  });
  const { user } = await openPreview(api);
  expect(api.requests.find(({ path }) => path === "/api/v1/risk-category-imports/")?.body).toEqual({
    upload_id: "upload-id",
    week: IMPORT_WEEK,
    source: "official_import",
  });
  expect(api.requests.filter(({ path }) => path.endsWith("/apply/"))).toHaveLength(0);
  for (const attempt of [1, 2]) {
    await user.click(screen.getByRole("button", { name: "Apply" }));
    const dialog = await screen.findByRole("dialog", { name: "Apply the risk for week 47?" });
    if (attempt === 1) {
      expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));
      await user.keyboard("{Escape}");
      await waitFor(() => {
        expect(document.activeElement).toBe(screen.getByRole("button", { name: "Apply" }));
      });
      await user.keyboard("{Enter}");
    }
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Apply" }),
    );
    await waitFor(() => {
      expect(attempts).toBe(attempt);
    });
    if (attempt === 1)
      await screen.findByText("We couldn't complete the action. Please try again.");
  }
  const result = await screen.findByRole("link", { name: "See the week's risk" });
  expect(result.getAttribute("href")).toBe("/quadrants/risk?week=2026-11-16");
  expect(
    api.requests.filter(({ path }) => path.endsWith("/apply/")).map(({ body }) => body),
  ).toEqual([{ expected_revision: 1 }, { expected_revision: 1 }]);
});

test("W27 coded row errors block apply without losing valid preview rows", async () => {
  const api = riskApi(preview({ errors: [{ code: "block_inaccessible", block_code: "MZ-159" }] }));
  const { user } = await openPreview(api);
  expect(
    await screen.findByText("You cannot access this block or it does not exist.", { exact: false }),
  ).toBeDefined();
  expect(screen.getByText("MZ-159", { exact: false }).closest("li")?.textContent).toContain(
    "You cannot access this block or it does not exist.",
  );
  expect(screen.getByText("MZ-158")).toBeDefined();
  const apply = screen.getByRole("button", { name: "Apply" });
  expect(apply.getAttribute("aria-disabled")).toBe("true");
  await user.click(apply);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(api.requests.filter(({ path }) => path.endsWith("/apply/"))).toHaveLength(0);
});

test.each([{ code: "unknown_shape" }, [{ code: "block_inaccessible", block_code: 159 }]])(
  "W27 rejects an unrecognized preview payload instead of enabling apply: %j",
  async (errors) => {
    const api = riskApi(preview({ errors }));
    await openPreview(api);
    expect(await screen.findByText(/received preview cannot be verified/)).toBeDefined();
    expect(screen.getByRole("button", { name: "Apply" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
  },
);

test("W27 exposes persisted provenance and forwards block and quadrant filters", async () => {
  const api = riskApi();
  await renderApp({
    path: `/quadrants/risk?week=${RISK_WEEK}&code=MZ-158&block=block-id&quadrant=quadrant-id`,
    fetch: api.fetch,
    language: "en",
  });
  const table = await screen.findByRole("table", { name: "Risk of each block" });
  expect(within(table).queryByText(IMPORT_ID)).toBeNull();
  expect(within(table).getByText("Risk Author")).toBeDefined();
  expect(within(table).getByText("Protocol 158")).toBeDefined();
  const request = api.requests.find(({ path }) => path.startsWith("/api/v1/risk-categories/"));
  expect(
    Object.fromEntries(new URL(request?.path ?? "", "https://example.org").searchParams),
  ).toMatchObject({ week: RISK_WEEK, code: "MZ-158", block: "block-id", quadrant: "quadrant-id" });
});

test("W27 does not create a preview after upload authority changes", async () => {
  const api = riskApi();
  let release: ((response: Response) => void) | undefined;
  let markStarted: (() => void) | undefined;
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  const upload = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const fetch = (request: Request) => {
    if (!request.url.includes("risk-category-import-uploads")) return api.fetch(request);
    markStarted?.();
    return upload;
  };
  const app = await renderApp({ path: IMPORT_PATH, fetch, language: "en" });
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Next" }));
  await user.upload(
    screen.getByLabelText("CSV file"),
    new File(["block_code,category"], "risk.csv"),
  );
  await user.click(screen.getByRole("button", { name: "See preview" }));
  await started;
  api.setRoute("GET /api/v1/me/", () =>
    Response.json({
      ...api.me,
      scope: { ...api.me.scope, quadrants: { mode: "none", ids: [] } },
    }),
  );
  await act(async () => {
    await app.queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
  });
  await screen.findByRole("heading", { name: "You don't have access to this section" });
  await act(async () => {
    release?.(
      Response.json(
        { upload_id: "old-upload", sha256: "old", size: 10 },
        {
          status: 201,
          headers: { "X-Session-Identity": FAKE_IDENTITY },
        },
      ),
    );
    await upload;
  });
  expect(api.requests.filter(({ path }) => path === "/api/v1/risk-category-imports/")).toHaveLength(
    0,
  );
});
