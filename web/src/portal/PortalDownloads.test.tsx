import { screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { apiError, createFakeApi } from "../test/fake-api";
import { renderApp } from "../test/render-app";

const PERIOD = { kind: "all_time", from: null, to: null };

const HOME = {
  organization: { name: "Región Norte", slug: "norte", logo_url: null },
  enabled_indicators: ["releases_total", "releases_by_week", "coverage"],
  suppression_policy_version: "portal.suppression.v2:threshold:k10:openqa1",
  indicators: { cutoff: null, period: PERIOD, values: {}, suppressed: {} },
};

function downloads(overrides: object) {
  return {
    suppression_policy_version: "portal.suppression.v2:threshold:k10:openqa1",
    signed_in: false,
    api_docs_url: null,
    reports: [],
    ...overrides,
  };
}

async function openDownloads(answer: Response) {
  const api = createFakeApi({
    "GET /api/v1/me/": apiError(401, "not_authenticated"),
    "GET /api/v1/portal/norte/": Response.json(HOME),
    "GET /api/v1/portal/norte/downloads/": answer,
  });
  await renderApp({ path: "/portal/norte/downloads", fetch: api.fetch });
}

describe("W71 portal downloads", () => {
  test("lists only the reports the server returns, each format as a download link", async () => {
    await openDownloads(
      Response.json(
        downloads({
          reports: [
            {
              report: "coverage",
              formats: ["csv", "pdf"],
              audience: "public",
              period: PERIOD,
              cutoff: "2026-11-30T12:00:00Z",
            },
          ],
        }),
      ),
    );
    const csv = await screen.findByRole("link", { name: "Descargar Cobertura por zona en CSV" });
    expect(csv.getAttribute("href")).toBe("/api/v1/portal/norte/downloads/coverage.csv");
    expect(csv.hasAttribute("download")).toBe(true);
    const pdf = screen.getByRole("link", { name: "Descargar Cobertura por zona en PDF" });
    expect(pdf.getAttribute("href")).toBe("/api/v1/portal/norte/downloads/coverage.pdf");
    const table = screen.getByRole("table", { name: "Reportes disponibles" });
    expect(within(table).queryByText("Liberaciones por semana")).toBeNull();
    expect(screen.getByRole("link", { name: "Descargas" })).toBeDefined();
  });

  test("a visitor without a session gets no API access section", async () => {
    await openDownloads(Response.json(downloads({})));
    expect(await screen.findByText("Por ahora no hay reportes para descargar.")).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Acceso por API" })).toBeNull();
  });

  test("a signed-in reader sees the sign-in-only report, the API access and the docs link", async () => {
    await openDownloads(
      Response.json(
        downloads({
          signed_in: true,
          api_docs_url: "/api/docs/",
          reports: [
            {
              report: "releases_by_week",
              formats: ["csv"],
              audience: "signed_in",
              period: PERIOD,
              cutoff: null,
            },
          ],
        }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "Acceso por API" })).toBeDefined();
    expect(screen.getByText("Solo con sesión")).toBeDefined();
    const docs = screen.getByRole("link", { name: "Ver la documentación de la API" });
    expect(docs.getAttribute("href")).toBe("/api/docs/");
  });
});
