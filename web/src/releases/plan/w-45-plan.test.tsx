import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { createFakeApi, makeMe } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";
import type { Me } from "../../session/me";
import type { Permit } from "../permits/permits-query";

const ID = "6b1f0d5e-0a43-4c19-8c0e-3d0f7f0a0001";
const SCHEDULE = `POST /api/v1/permits/${ID}/schedule/`;
const WHOLE: Me["scope"] = {
  centers: { mode: "all", ids: [] },
  quadrants: { mode: "all", ids: [] },
};
const PLANNER = makeMe({ permissions: ["permit.manage", "schedule.manage"], scope: WHOLE });
const ZONE = {
  type: "Polygon",
  coordinates: [
    [
      [-99.1, 19.0],
      [-98.9, 19.0],
      [-98.9, 19.2],
      [-99.1, 19.2],
      [-99.1, 19.0],
    ],
  ],
};

const permit = (overrides: Partial<Permit> = {}) => ({
  id: ID,
  code: "P-014",
  center: "c1",
  center_code: "C-07",
  quadrant: "q1",
  quadrant_code: "Q-08",
  type_name: "Convenio estatal",
  revision: 3,
  current_version: {
    id: "v1",
    permit: ID,
    revision: 1,
    type: "t1",
    requirements: { max_gps_accuracy_m: 25 },
    number: "014/2026",
    authority: "Secretaría de Salud",
    official_document: "d1",
    document_attestation: "Verificado",
    geometry: ZONE,
    valid_from: "2026-01-01T06:00:00Z",
    valid_to: "2027-12-31T06:00:00Z",
    created_by: null,
    created_at: "2026-01-01T06:00:00Z",
  },
  suspension: null,
  blocked_by: [],
  created_by: null,
  created_at: "2026-01-01T06:00:00Z",
  ...overrides,
});

const page = (results: object[]) =>
  Response.json({ count: results.length, next: null, previous: null, results });
const releasePoint = (id: string, code: string, location: number[]) => ({
  id,
  code,
  quadrant: "q1",
  current_version: { id: `${id}-v`, point: id, location, version: 1 },
});

async function openRecord(row: Permit, me = PLANNER) {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(me),
    "GET /api/v1/permits/": page([row]),
    [`GET /api/v1/permits/${ID}/`]: Response.json(row),
    "GET /api/v1/release-points/": page([
      releasePoint("rp-in", "RP-IN", [-99.0, 19.1]),
      releasePoint("rp-out", "RP-OUT", [-90.0, 10.0]),
    ]),
    "GET /api/v1/lookups/users/": page([
      { id: "u-courier", display_name: "Ana Repartidora", is_courier: true },
      { id: "u-admin", display_name: "Beto Admin", is_courier: false },
    ]),
  });
  await renderApp({ path: "/releases/permits/P-014", fetch: api.fetch, me });
  return api;
}

const conflict = (reason: string) =>
  Response.json(
    {
      code: "release_state_conflict",
      detail: "x",
      blocked_by: [{ reason, unblocked_by_role: "admin", link: "" }],
    },
    { status: 409 },
  );

async function fillAndSend(dialog: HTMLElement) {
  await userEvent.click(within(dialog).getByRole("combobox", { name: /Punto de liberación/ }));
  await userEvent.click(await screen.findByRole("option", { name: "RP-IN" }));
  await userEvent.click(within(dialog).getByRole("combobox", { name: /Repartidor/ }));
  await userEvent.click(await screen.findByRole("option", { name: "Ana Repartidora" }));
  await userEvent.type(within(dialog).getByLabelText(/Día de la liberación/), "2026-12-03");
  await userEvent.click(within(dialog).getByRole("button", { name: "Planear liberación" }));
}

describe("W45 plan release", () => {
  test("sends release_point_id, courier, day and the permit revision, and shows the task", async () => {
    const api = await openRecord(permit());
    api.setRoute(
      SCHEDULE,
      Response.json(
        {
          task_id: "t1",
          release_point_id: "rp-in",
          permit_version_id: "v1",
          due_date: "2026-12-03",
          courier_id: "u-courier",
        },
        { status: 201 },
      ),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Planear liberación" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("combobox", { name: /Punto de liberación/ }));
    // Only points inside the permit zone are offered; the courier list holds couriers only.
    expect(screen.queryByRole("option", { name: "RP-OUT" })).toBeNull();
    await userEvent.click(await screen.findByRole("option", { name: "RP-IN" }));
    await userEvent.click(within(dialog).getByRole("combobox", { name: /Repartidor/ }));
    expect(screen.queryByRole("option", { name: "Beto Admin" })).toBeNull();
    await userEvent.click(await screen.findByRole("option", { name: "Ana Repartidora" }));
    await userEvent.type(within(dialog).getByLabelText(/Día de la liberación/), "2026-12-03");
    await userEvent.click(within(dialog).getByRole("button", { name: "Planear liberación" }));
    expect(await within(dialog).findByText("Liberación planeada.")).toBeDefined();
    expect(within(dialog).getByText("RP-IN")).toBeDefined();
    expect(within(dialog).getByText("Ana Repartidora")).toBeDefined();
    const sent = api.requests.filter((request) => request.method === "POST");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toEqual({
      release_point_id: "rp-in",
      courier_id: "u-courier",
      due_date: "2026-12-03",
      expected_revision: 3,
    });
  });

  test.each([
    ["release_schedule_blocked", /fuera de la zona o de la vigencia/],
    ["release_schedule_conflict", /ya tiene una liberación ese día con otro repartidor/],
    ["permit_revision_conflict", /El permiso cambió/],
  ])("a 409 %s shows its message and keeps the form", async (reason, message) => {
    const api = await openRecord(permit());
    api.setRoute(SCHEDULE, conflict(reason));
    await userEvent.click(await screen.findByRole("button", { name: "Planear liberación" }));
    const dialog = await screen.findByRole("dialog");
    await fillAndSend(dialog);
    expect(await within(dialog).findByText(message)).toBeDefined();
    expect(within(dialog).getByLabelText<HTMLInputElement>(/Día de la liberación/).value).toBe(
      "2026-12-03",
    );
  });

  test("a blocked permit shows the action disabled with the reason; no permission hides it", async () => {
    await openRecord(
      permit({
        blocked_by: [{ reason: "permit_suspended", unblocked_by_role: "admin", link: "" }],
      }),
    );
    const button = await screen.findByRole("button", { name: "Planear liberación" });
    expect(button).toHaveProperty("disabled", true);
    expect(button.getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.getByText(/El permiso está bloqueado; no se puede planear/)).toBeDefined();
  });

  test("without schedule.manage the action is not rendered", async () => {
    await openRecord(
      permit(),
      makeMe({ permissions: ["permit.manage", "permit.suspend"], scope: WHOLE }),
    );
    await screen.findByRole("heading", { level: 1, name: /P-014/ });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Planear liberación" })).toBeNull();
    });
  });
});
