import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { createFakeApi, makeMe } from "../../test/fake-api";
import type { FakeApiRoutes, RecordedRequest } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";
import { exportJobPollInterval } from "./export-job-query";
import type { ExportJob } from "./export-job-query";

const JOB_ID = "00000000-0000-4000-8000-000000000057";
const JOB_PATH = `/api/v1/export-jobs/${JOB_ID}/`;

function job(status: string, errorCode = ""): ExportJob {
  return {
    id: JOB_ID,
    dataset: "readings",
    file_format: "csv",
    date_from: "2026-11-01",
    date_to: "2026-11-25",
    include_voided: false,
    status,
    error_code: errorCode,
    row_count: null,
    created_at: "2026-11-25T16:00:00Z",
    finished_at: null,
    expires_at: null,
  };
}

/** A reply the test settles by hand: the screen is observed while the answer is still pending. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function openExports() {
  const pending = deferred<Response>();
  const requests: RecordedRequest[] = [];
  const routes: FakeApiRoutes = {
    "GET /api/v1/me/": Response.json(makeMe({ permissions: ["export.run"] })),
    "GET /api/v1/export/": Response.json({ job_id: JOB_ID, status_url: JOB_PATH }, { status: 202 }),
    [`GET ${JOB_PATH}`]: (request) => {
      requests.push(request);
      return pending.promise;
    },
  };
  const api = createFakeApi(routes);
  const app = await renderApp({ path: "/regulatory/exports", fetch: api.fetch });
  return { api, app, pending, jobRequests: requests };
}

async function pickDays() {
  await userEvent.click(await screen.findByRole("button", { name: "Periodo" }));
  const cells = await screen.findAllByRole("gridcell");
  await userEvent.click(within(cells[3] as HTMLElement).getByRole("button"));
  await userEvent.click(within(cells[5] as HTMLElement).getByRole("button"));
  await userEvent.keyboard("{Escape}");
}

/** Walks the three steps and presses Download: the server answers 202. */
async function startLargeExport() {
  const next = await screen.findByRole("button", { name: "Siguiente" });
  await userEvent.click(next);
  await pickDays();
  await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  await userEvent.click(screen.getByRole("button", { name: "Descargar" }));
}

describe("W57 export above one response (202)", () => {
  test("shows the status while the job runs and offers the download when it is ready", async () => {
    const { pending } = await openExports();
    await startLargeExport();

    expect(await screen.findByText("Preparando el archivo")).toBeDefined();
    pending.resolve(Response.json(job("ready")));

    const link = await screen.findByRole("link", { name: "Descargar archivo" });
    expect(link.getAttribute("href")).toBe(`${JOB_PATH}download/`);
    expect(screen.getByText("Listo")).toBeDefined();
  });

  test.each([
    ["export_failed", "No se pudo preparar el archivo."],
    ["export_timed_out", "Preparar el archivo tardó demasiado."],
  ])("a failed job (%s) shows its message and retries with a new request", async (code, text) => {
    const { api, pending } = await openExports();
    await startLargeExport();
    pending.resolve(Response.json(job("failed", code)));

    expect(await screen.findByText(text, { exact: false })).toBeDefined();
    const before = api.requests.filter((r) => r.path.startsWith("/api/v1/export/")).length;
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => {
      expect(api.requests.filter((r) => r.path.startsWith("/api/v1/export/")).length).toBe(
        before + 1,
      );
    });
  });

  test("an expired job says so and offers a retry", async () => {
    const { pending } = await openExports();
    await startLargeExport();
    pending.resolve(Response.json(job("expired")));

    expect(
      await screen.findByText("El archivo venció. Vuelve a prepararlo.", { exact: false }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeDefined();
  });

  test("leaving the screen cancels the pending request and polls no more", async () => {
    const { app, pending, jobRequests } = await openExports();
    await startLargeExport();
    await screen.findByText("Preparando el archivo");
    await waitFor(() => {
      expect(jobRequests.length).toBe(1);
    });

    app.unmount();
    expect(jobRequests[0]?.signal.aborted).toBe(true);
    pending.resolve(Response.json(job("queued")));
    await Promise.resolve();
    expect(jobRequests.length).toBe(1);
  });
});

describe("exportJobPollInterval", () => {
  test("backs off from 2 s to a 15 s ceiling while the job is not finished", () => {
    const delays = [1, 2, 3, 4, 5, 6, 7].map((updates) =>
      exportJobPollInterval("running", updates),
    );
    expect(delays).toEqual([2000, 3000, 4500, 6750, 10125, 15000, 15000]);
    expect(exportJobPollInterval(undefined, 0)).toBe(2000);
  });

  test.each(["ready", "failed", "expired"])("stops at the terminal state %s", (status) => {
    expect(exportJobPollInterval(status, 3)).toBe(false);
  });
});
