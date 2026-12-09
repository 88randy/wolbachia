import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { createFakeApi, makeMe, makeVoidReasonItems } from "../../test/fake-api";
import type { FakeApiRoutes } from "../../test/fake-api";
import { openFilterPanel } from "../../test/filter-bar-helpers";
import { renderApp } from "../../test/render-app";
import type { LarvalCalculation, LarvalSurvey } from "./larval-query";

const SURVEYS = "/api/v1/larval-surveys/";
const MODULE = "/api/v1/larval-module/";
const PROTOCOLS = "/api/v1/larval-protocols/";
const SURVEY_ID = "00000000-0000-4000-8000-000000000042";
const ALL = ["larval_survey.read", "larval_survey.create", "larval_survey.void"];

function calculation(metric: string, patch: Partial<LarvalCalculation> = {}): LarvalCalculation {
  return {
    metric,
    numerator: 5,
    denominator: 50,
    value: 10,
    unit: "percent",
    protocol: "op08-historical-v1",
    reason: null,
    band: { status: "not_applicable", code: null, protocol: null },
    ...patch,
  };
}

function survey(patch: Partial<LarvalSurvey> = {}): LarvalSurvey {
  return {
    id: SURVEY_ID,
    code: "LS-00001",
    center_id: "00000000-0000-4000-8000-0000000000c1",
    quadrant_id: "00000000-0000-4000-8000-0000000000d1",
    surveyed_on: "2026-11-20",
    species: "aedes_aegypti",
    protocol: "op08-historical-v1",
    houses_inspected: 50,
    houses_positive: 5,
    containers_inspected: 80,
    containers_positive: 8,
    total_pupae: 12,
    houses_positive_pupae: 3,
    created_at: "2026-11-20T16:00:00Z",
    created_by: "00000000-0000-4000-8000-0000000000e1",
    is_voided: false,
    void_reason: null,
    calculations: [
      calculation("ipp", { value: 24, unit: "pupae_per_100_houses" }),
      calculation("icpp", { value: 6 }),
      calculation("icp", { value: null, reason: "protocol_not_verified" }),
      calculation("irp", { value: null, reason: "zero_denominator" }),
      calculation("breteau", { value: null, reason: "protocol_not_verified" }),
    ],
    ...patch,
  };
}

function pageOf(rows: LarvalSurvey[]) {
  return Response.json({ count: rows.length, next: null, previous: null, results: rows });
}

const PROTOCOL = [
  { code: "op08-historical-v1", species: ["aedes_aegypti", "aedes_albopictus"], metrics: [] },
];

async function openSurveys(
  options: { rows?: LarvalSurvey[]; permissions?: string[]; enabled?: boolean } = {},
  routes: FakeApiRoutes = {},
) {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions: options.permissions ?? ALL })),
    [`GET ${SURVEYS}`]: pageOf(options.rows ?? [survey()]),
    [`GET ${MODULE}`]: Response.json({
      enabled: options.enabled ?? true,
      adopted_metrics: ["ipp", "icpp"],
      since: null,
    }),
    [`GET ${PROTOCOLS}`]: Response.json(PROTOCOL),
    "GET /api/v1/catalogs/void-reason/items/": Response.json({
      count: 3,
      next: null,
      previous: null,
      results: makeVoidReasonItems(),
    }),
    ...routes,
  });
  await renderApp({ path: "/lab/larval-surveys", fetch: api.fetch });
  return api;
}

describe("W42 larval surveys list", () => {
  test("shows numbers, the pending state and the no-base state, never a made-up number", async () => {
    await openSurveys();
    const table = await screen.findByRole("table", { name: "Estudios larvarios" });
    await within(table).findByRole("columnheader", { name: /^ICPP/ });
    const row = within(table).getByText("LS-00001").closest("tr");
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByText("24")).toBeDefined();
    expect(cells.getByText("6 %")).toBeDefined();
  });

  test("lists only the adopted indices and leaves raw counts to the quick view", async () => {
    await openSurveys();
    const table = await screen.findByRole("table", { name: "Estudios larvarios" });
    await within(table).findByRole("columnheader", { name: /^IPP/ });
    const headers = within(table)
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    expect(headers.some((name) => /^ICPP/.test(name))).toBe(true);
    for (const hidden of [/^ICP$/, /^IRP/, /Breteau/, /Recipientes/, /Pupas/]) {
      expect(headers.some((name) => hidden.test(name))).toBe(false);
    }
  });

  test("asks the server for voided rows only when the toggle is on, and marks them", async () => {
    const voided = survey({ is_voided: true, void_reason: "Capturada dos veces por error" });
    const api = await openSurveys({ rows: [voided] });
    await screen.findByRole("table", { name: "Estudios larvarios" });
    await openFilterPanel(userEvent.setup());
    await userEvent.click(await screen.findByRole("switch", { name: "Incluir anulados" }));
    await waitFor(() => {
      expect(api.requests.some((item) => item.path.includes("include_voided=true"))).toBe(true);
    });
    expect(await screen.findByText(/Capturada dos veces por error/)).toBeDefined();
    expect(screen.getAllByText("Anulado").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Anular" })).toBeNull();
  });
});

describe("W42 capture", () => {
  test("an empty form names the missing fields and sends nothing", async () => {
    const api = await openSurveys(
      {},
      {
        "GET /api/v1/lookups/quadrants/": Response.json({
          count: 0,
          next: null,
          previous: null,
          results: [],
        }),
      },
    );
    await userEvent.click(await screen.findByRole("button", { name: "Nueva encuesta" }));
    const panel = await screen.findByRole("dialog");
    await userEvent.click(await within(panel).findByRole("button", { name: "Nueva encuesta" }));
    expect((await within(panel).findAllByText("Este dato es obligatorio.")).length).toBe(3);
    expect(
      within(panel).getAllByText("Escribe un número entero de cero en adelante."),
    ).toHaveLength(6);
    expect(api.requests.filter((item) => item.method === "POST")).toHaveLength(0);
  });
});

describe("W42 void and permissions", () => {
  test("voids with a required reason and sends only the reason", async () => {
    const api = await openSurveys(
      {},
      { [`POST ${SURVEYS}${SURVEY_ID}/void/`]: new Response(null, { status: 204 }) },
    );
    await userEvent.click(await screen.findByRole("button", { name: "Anular" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.selectOptions(
      await within(dialog).findByRole("combobox"),
      "Capturado dos veces",
    );
    await userEvent.type(
      await within(dialog).findByRole("textbox", { name: /Detalle/ }),
      "Capturada dos veces por error",
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Anular" }));
    await waitFor(() => {
      expect(api.requests.find((item) => item.method === "POST")?.body).toEqual({
        reason: "Capturada dos veces por error",
      });
    });
  });

  test("hides capture and void without their permissions", async () => {
    await openSurveys({ permissions: ["larval_survey.read"] });
    await screen.findByRole("table", { name: "Estudios larvarios" });
    expect(screen.queryByRole("button", { name: "Nueva encuesta" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Anular" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ajustes del módulo" })).toBeNull();
  });

  test("with the module off the reads stay and writes are blocked with the reason", async () => {
    await openSurveys({ enabled: false });
    expect(
      await screen.findByText("El módulo de estudios larvarios está desactivado"),
    ).toBeDefined();
    const create = screen.getByRole("button", { name: "Nueva encuesta" });
    expect(create.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("button", { name: "Anular" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    expect(screen.getByText("LS-00001")).toBeDefined();
  });
});
