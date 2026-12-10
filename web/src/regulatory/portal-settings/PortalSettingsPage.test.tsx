import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { apiError, createFakeApi, makeMe } from "../../test/fake-api";
import type { FakeApiRoutes } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";
import { CONFIG } from "./portal-fixtures";

const HOME = {
  organization: { name: "Región Norte", slug: "norte", logo_url: null },
  enabled_indicators: ["releases_total"],
  suppression_policy_version: "portal.suppression.v2:threshold:k10:openqa1",
  indicators: {
    cutoff: "2026-11-30T12:00:00Z",
    period: { kind: "all_time", from: null, to: null },
    values: { releases_total: null },
    suppressed: { releases_total: true },
  },
};

async function openSettings(update: FakeApiRoutes[string]) {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions: ["portal.manage"] })),
    "GET /api/v1/portal-settings/": Response.json(CONFIG),
    "GET /api/v1/portal-settings/history/": Response.json({
      next: null,
      previous: null,
      results: [CONFIG],
    }),
    "GET /api/v1/portal/norte/": Response.json(HOME),
    "PUT /api/v1/portal-settings/update/": update,
  });
  await renderApp({ path: "/regulatory/portal-settings", fetch: api.fetch });
  return api;
}

const saves = (api: Awaited<ReturnType<typeof openSettings>>) =>
  api.requests.filter((request) => request.method === "PUT");

async function save() {
  await userEvent.click(await screen.findByRole("button", { name: "Guardar cambios" }));
}

describe("REG-06 portal configuration form", () => {
  test("saves the whole configuration with nulls for the unused fields and the loaded revision", async () => {
    const api = await openSettings(Response.json({ ...CONFIG, revision: 4 }));
    await save();
    await waitFor(() => {
      expect(saves(api)).toHaveLength(1);
    });
    expect(saves(api)[0]?.body).toEqual({
      enabled: true,
      indicators: ["releases_total", "releases_by_week", "coverage"],
      suppression_mode: "threshold",
      min_cell: 10,
      exclude_open_blind_counts: true,
      totals_period: "all_time",
      totals_weeks: null,
      totals_from: null,
      totals_to: null,
      trends_weeks: null,
      coverage_period: "all_time",
      coverage_weeks: null,
      coverage_from: null,
      coverage_to: null,
      downloads: [{ report: "releases_by_week", formats: ["csv"], audience: "public" }],
      show_everything_ack: false,
      expected_revision: 3,
    });
  });

  test("shows the history and a preview read with the saved configuration", async () => {
    const api = await openSettings(Response.json(CONFIG));
    expect(await screen.findByRole("heading", { name: "Historial de versiones" })).toBeDefined();
    expect(await screen.findByText("Dato protegido")).toBeDefined();
    expect(api.requests.some((request) => request.path.endsWith("/portal/norte/?preview=1"))).toBe(
      true,
    );
  });

  test("show everything warns, and the server's missing acknowledgment lands on its checkbox", async () => {
    const api = await openSettings(
      apiError(400, "validation_error", {
        fields: { show_everything_ack: [{ code: "portal_show_everything_ack_required" }] },
      }),
    );
    await userEvent.click(await screen.findByRole("radio", { name: "Mostrar todo" }));
    expect(screen.getByText(/podría deducir datos de zonas/)).toBeDefined();
    await save();
    expect(await screen.findByText("Marca la casilla para publicar sin protección.")).toBeDefined();
    expect(saves(api)[0]?.body).toMatchObject({
      suppression_mode: "none",
      min_cell: null,
      show_everything_ack: false,
    });
  });

  test("a k below the minimum is sent as typed and the coded error shows under the field", async () => {
    const api = await openSettings(
      apiError(400, "validation_error", {
        fields: { min_cell: [{ code: "portal_min_cell_invalid" }] },
      }),
    );
    const field = await screen.findByLabelText("Mínimo de casos por celda (k)");
    await userEvent.clear(field);
    await userEvent.type(field, "1");
    await save();
    expect(await screen.findByText(/El mínimo es/)).toBeDefined();
    expect(saves(api)[0]?.body).toMatchObject({ suppression_mode: "threshold", min_cell: 1 });
  });

  test("a stale revision asks the person to reload instead of overwriting", async () => {
    await openSettings(apiError(409, "portal_configuration_conflict"));
    await save();
    expect(await screen.findByText(/Otra persona guardó cambios/)).toBeDefined();
    expect(screen.getByRole("button", { name: "Recargar" })).toBeDefined();
  });
});
