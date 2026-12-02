import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { createFakeApi, makeMe } from "../../../test/fake-api";
import { renderApp } from "../../../test/render-app";
import type { Me } from "../../../session/me";

const WHOLE: Me["scope"] = {
  centers: { mode: "all", ids: [] },
  quadrants: { mode: "all", ids: [] },
};
const MANAGER = makeMe({ permissions: ["release.read", "permit.manage"], scope: WHOLE });
const READER = makeMe({ permissions: ["release.read"], scope: WHOLE });
const BULK = "POST /api/v1/release-devices/bulk/";

const page = (results: object[]) =>
  Response.json({ count: results.length, next: null, previous: null, results });
// eslint-disable-next-line max-params -- test fixture builder
const lot = (id: string, code: string, quadrant: string | null, isBiological: boolean) => ({
  id,
  code,
  quadrant,
  supply_version: { is_biological: isBiological },
});

async function open(me = MANAGER) {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(me),
    "GET /api/v1/release-devices/": page([]),
    "GET /api/v1/lots/": page([
      lot("l1", "LOT-1", "q1", true),
      lot("l2", "LOT-NOQ", null, true),
      lot("l3", "LOT-CHEM", "q1", false),
    ]),
  });
  await renderApp({ path: "/releases/devices", fetch: api.fetch, me });
  return api;
}

async function fillForm(dialog: HTMLElement) {
  await userEvent.click(within(dialog).getByRole("combobox", { name: /Lote de origen/ }));
  await userEvent.click(await screen.findByRole("option", { name: "LOT-1" }));
  await userEvent.type(within(dialog).getByLabelText(/Prefijo del código/), "RD-");
  await userEvent.type(within(dialog).getByLabelText(/Cantidad/), "3");
}

describe("W47 bulk registration", () => {
  test("previews every code, submits once and lists the created devices", async () => {
    const api = await open();
    api.setRoute(
      BULK,
      Response.json(
        {
          devices: ["RD-001", "RD-002", "RD-003"].map((code) => ({ id: `id-${code}`, code })),
        },
        { status: 201 },
      ),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Registrar desde un lote" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("combobox", { name: /Lote de origen/ }));
    // Only biological lots bound to a quadrant are offered.
    expect(screen.queryByRole("option", { name: "LOT-NOQ" })).toBeNull();
    expect(screen.queryByRole("option", { name: "LOT-CHEM" })).toBeNull();
    await userEvent.click(await screen.findByRole("option", { name: "LOT-1" }));
    await userEvent.type(within(dialog).getByLabelText(/Prefijo del código/), "RD-");
    await userEvent.type(within(dialog).getByLabelText(/Cantidad/), "3");
    expect(within(dialog).getByText("Códigos que se crearán (3)")).toBeDefined();
    expect(within(dialog).getByText("RD-001")).toBeDefined();
    expect(within(dialog).getByText("RD-003")).toBeDefined();
    await userEvent.dblClick(
      within(dialog).getByRole("button", { name: "Registrar dispositivos" }),
    );
    expect(await within(dialog).findByText("Se crearon 3 dispositivos.")).toBeDefined();
    const sent = api.requests.filter((request) => request.method === "POST");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toEqual({
      source_lot: "l1",
      quadrant: "q1",
      codes: ["RD-001", "RD-002", "RD-003"],
    });
    expect(within(dialog).getByRole("link", { name: "RD-002" })).toBeDefined();
  });

  test("a taken code shows the codes from the 409 and keeps the form", async () => {
    const api = await open();
    api.setRoute(
      BULK,
      Response.json(
        {
          code: "release_state_conflict",
          detail: "x",
          blocked_by: [
            {
              reason: "release_device_code_conflict",
              unblocked_by_role: "admin",
              link: "",
              params: { codes: "RD-002", count: 1 },
            },
          ],
        },
        { status: 409 },
      ),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Registrar desde un lote" }));
    const dialog = await screen.findByRole("dialog");
    await fillForm(dialog);
    await userEvent.click(within(dialog).getByRole("button", { name: "Registrar dispositivos" }));
    expect(await within(dialog).findByText("Estos códigos ya existen: RD-002.")).toBeDefined();
    expect(within(dialog).getByLabelText<HTMLInputElement>(/Prefijo del código/).value).toBe("RD-");
  });

  test("more than 500 is refused before sending, and without permit.manage the action is hidden", async () => {
    const api = await open();
    await userEvent.click(await screen.findByRole("button", { name: "Registrar desde un lote" }));
    const dialog = await screen.findByRole("dialog");
    await fillForm(dialog);
    await userEvent.clear(within(dialog).getByLabelText(/Cantidad/));
    await userEvent.type(within(dialog).getByLabelText(/Cantidad/), "501");
    await userEvent.click(within(dialog).getByRole("button", { name: "Registrar dispositivos" }));
    expect(api.requests.filter((request) => request.method === "POST")).toHaveLength(0);
    expect(within(dialog).getAllByText("De 1 a 500 dispositivos por lote.").length).toBeGreaterThan(
      1,
    );
  });

  test("a reader without permit.manage does not see the bulk action", async () => {
    await open(READER);
    await screen.findByRole("heading", { level: 1, name: "Dispositivos de liberación" });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Registrar desde un lote" })).toBeNull();
    });
  });
});
