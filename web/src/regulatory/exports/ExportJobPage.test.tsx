import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { apiError, createFakeApi, makeMe } from "../../test/fake-api";
import type { FakeApiRoutes } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";
import type { ExportJob, ExportPreview, ExportRevision } from "./export-job-query";

const JOB_ID = "00000000-0000-4000-8000-000000000057";
const NEXT_ID = "00000000-0000-4000-8000-000000000058";
const BASE = "/api/v1/export-jobs/";

function job(status: string, id = JOB_ID): ExportJob {
  return {
    id,
    dataset: "readings",
    file_format: "csv",
    date_from: "2026-11-01",
    date_to: "2026-11-25",
    include_voided: false,
    status,
    error_code: "",
    row_count: 120,
    created_at: "2026-11-25T16:00:00Z",
    finished_at: null,
    expires_at: null,
  };
}

function entry(revision: number, status: string, reason: string | null): ExportRevision {
  const id = revision === 1 ? JOB_ID : NEXT_ID;
  return { revision, reason, job: job(status, id), sha256: "", size_bytes: 2048 };
}

const PREVIEW: ExportPreview = {
  job_id: JOB_ID,
  columns: ["quadrant", "eggs"],
  rows: [
    ["Q-01", "10"],
    ["Q-02", "12"],
  ],
  row_count: 120,
  truncated: true,
};

async function openJob(status: string, routes: FakeApiRoutes = {}) {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions: ["export.run"] })),
    [`GET ${BASE}${JOB_ID}/`]: Response.json(job(status)),
    [`GET ${BASE}${JOB_ID}/revisions/`]: Response.json([entry(1, status, null)]),
    ...routes,
  });
  await renderApp({ path: `/regulatory/exports/${JOB_ID}`, fetch: api.fetch });
  return api;
}

async function writeReason(text: string) {
  await userEvent.click(await screen.findByRole("button", { name: "Revisar" }));
  const panel = await screen.findByRole("dialog");
  await userEvent.type(within(panel).getByRole("textbox"), text);
  return panel;
}

describe("official export job page", () => {
  test("previews the first rows, says the view is partial and offers the PDF", async () => {
    await openJob("ready", { [`GET ${BASE}${JOB_ID}/preview/`]: Response.json(PREVIEW) });
    const table = await screen.findByRole("table", { name: "Vista previa" });
    expect(within(table).getByText("Q-02")).toBeDefined();
    expect(screen.getByText(/Vista parcial/)).toBeDefined();
    const pdf = screen.getByRole("link", { name: "Ver vista previa en PDF" });
    expect(pdf.getAttribute("href")).toBe(`${BASE}${JOB_ID}/preview-pdf/`);
  });

  test("lists the original and its revisions with the reason of each", async () => {
    await openJob("ready", {
      [`GET ${BASE}${JOB_ID}/preview/`]: Response.json(PREVIEW),
      [`GET ${BASE}${JOB_ID}/revisions/`]: Response.json([
        entry(1, "ready", null),
        entry(2, "queued", "Faltaba un cuadrante"),
      ]),
    });
    const history = await screen.findByRole("table", { name: "Historial de revisiones" });
    expect(await within(history).findByText(/Original/)).toBeDefined();
    expect(within(history).getByText("Faltaba un cuadrante")).toBeDefined();
    expect(within(history).getByRole("link", { name: "2" }).getAttribute("href")).toContain(
      NEXT_ID,
    );
  });

  test("a revision needs a reason, sends only the reason and opens the new job", async () => {
    const api = await openJob("ready", {
      [`GET ${BASE}${JOB_ID}/preview/`]: Response.json(PREVIEW),
      [`POST ${BASE}${JOB_ID}/revisions/`]: Response.json(
        { job_id: NEXT_ID, status_url: `${BASE}${NEXT_ID}/` },
        { status: 202 },
      ),
      [`GET ${BASE}${NEXT_ID}/`]: Response.json(job("queued", NEXT_ID)),
      [`GET ${BASE}${NEXT_ID}/revisions/`]: Response.json([entry(1, "ready", null)]),
    });
    const panel = await writeReason("corto");
    await userEvent.click(within(panel).getByRole("button", { name: "Crear revisión" }));
    expect(api.requests.filter((item) => item.method === "POST")).toHaveLength(0);
    await userEvent.type(within(panel).getByRole("textbox"), " pero ya suficiente");
    await userEvent.click(within(panel).getByRole("button", { name: "Crear revisión" }));
    await waitFor(() => {
      expect(api.requests.find((item) => item.method === "POST")?.body).toEqual({
        reason: "corto pero ya suficiente",
      });
    });
    await waitFor(() => {
      expect(api.requests.some((item) => item.path === `${BASE}${NEXT_ID}/`)).toBe(true);
    });
  });

  test("maps export_not_revisable to its own message and keeps the reason", async () => {
    await openJob("ready", {
      [`GET ${BASE}${JOB_ID}/preview/`]: Response.json(PREVIEW),
      [`POST ${BASE}${JOB_ID}/revisions/`]: apiError(409, "export_not_revisable"),
    });
    const panel = await writeReason("Faltaba un cuadrante");
    await userEvent.click(within(panel).getByRole("button", { name: "Crear revisión" }));
    expect(await within(panel).findByText(/ya no se puede revisar/)).toBeDefined();
    expect(within(panel).getByRole<HTMLTextAreaElement>("textbox").value).toBe(
      "Faltaba un cuadrante",
    );
  });

  test("maps an expired preview to export_expired", async () => {
    await openJob("ready", {
      [`GET ${BASE}${JOB_ID}/preview/`]: apiError(410, "export_expired"),
    });
    expect(await screen.findByText(/El archivo venció/)).toBeDefined();
  });

  test("a failed file has no preview and Revisar says why it is blocked", async () => {
    const api = await openJob("failed");
    const revise = await screen.findByRole("button", { name: "Revisar" });
    expect(revise.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getAllByText(/no se pudo preparar/i).length).toBeGreaterThan(0);
    expect(api.requests.some((item) => item.path.endsWith("/preview/"))).toBe(false);
  });
});
