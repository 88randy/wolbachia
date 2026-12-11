import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { createFakeApi, makeMe } from "../../test/fake-api";
import type { FakeApiRoutes } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";
import deadlineSource from "./ArcoDeadline.tsx?raw";

const ID = "6b1f6d0e-52a3-4f43-9f43-0c1d2e3f4a5b";
const OTHER = "7c2a7e1f-63b4-4a54-8a54-1d2e3f4a5b6c";

const BASE = {
  id: ID,
  request_type: "access",
  requester_reference: "ARCO-0001",
  received_on: "2026-12-01",
  due_on: "2026-12-29",
  responded_on: null,
  fulfilment_due_on: null,
  status: "in_progress",
  owner_id: null,
  owner_name: null,
  resolution_note: "",
  resolved_at: null,
  remaining_days: 18,
  remaining_business_days: 12,
  active_stage: "response",
  response_extended: false,
  fulfilment_extended: false,
  created_at: "2026-12-01T10:00:00Z",
};

const FULFILMENT = {
  ...BASE,
  id: OTHER,
  requester_reference: "ARCO-0002",
  status: "responded",
  responded_on: "2026-12-10",
  fulfilment_due_on: "2027-01-04",
  remaining_business_days: 2,
  active_stage: "fulfilment",
};

function conflict(reason: string, params: Record<string, string | number>) {
  return Response.json(
    { code: reason, detail: "blocked", blocked_by: [{ reason, params }] },
    { status: 409 },
  );
}

function open(extra: FakeApiRoutes = {}) {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(
      makeMe({ permissions: ["arco_request.read", "arco_request.manage"] }),
    ),
    "GET /api/v1/arco-requests/": Response.json({
      next: null,
      previous: null,
      results: [BASE, FULFILMENT],
    }),
    ...extra,
  });
  return { api, run: () => renderApp({ path: "/regulatory/arco-requests", fetch: api.fetch }) };
}

const lastPost = (api: ReturnType<typeof createFakeApi>, suffix: string) =>
  api.requests.find((request) => request.method === "POST" && request.path.endsWith(suffix));

describe("W58 ARCO deadlines come from the server (REG-02-G1)", () => {
  test("the page never counts days itself", () => {
    expect(deadlineSource).not.toContain("LEGAL_DAYS");
  });

  test("shows the business days left and the active stage of each request", async () => {
    await open().run();
    expect(await screen.findByText("12 días hábiles restantes")).toBeDefined();
    expect(screen.getByText("2 días hábiles restantes")).toBeDefined();
    expect(screen.getByText("Plazo de respuesta")).toBeDefined();
    expect(screen.getByText("Plazo de cumplimiento")).toBeDefined();
  });

  test("an overdue request says so in business days", async () => {
    const overdue = { ...BASE, remaining_business_days: -3 };
    await open({
      "GET /api/v1/arco-requests/": Response.json({
        next: null,
        previous: null,
        results: [overdue],
      }),
    }).run();
    expect(await screen.findByText("Vencida hace 3 días hábiles")).toBeDefined();
  });

  test("a missing holiday calendar refuses the registration and names the year", async () => {
    const { api, run } = open({
      "POST /api/v1/arco-requests/": conflict("holiday_calendar_missing", { year: 2029 }),
    });
    await run();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Registrar solicitud" }));
    const panel = within(await screen.findByRole("dialog"));
    await user.selectOptions(panel.getByRole("combobox", { name: /Tipo de solicitud/ }), "Acceso");
    await user.type(panel.getByRole("textbox", { name: /Referencia del solicitante/ }), "ARCO-9");
    await user.click(panel.getByRole("button", { name: "Registrar" }));
    expect(await panel.findByText(/No hay calendario de días festivos para 2029/)).toBeDefined();
    expect(lastPost(api, "/arco-requests/")?.body).not.toHaveProperty("due_on");
  });
});

describe("W58 extend, respond and history", () => {
  test("extends the active stage with a required justification", async () => {
    const { api, run } = open({
      "POST /api/v1/arco-requests/6b1f6d0e-52a3-4f43-9f43-0c1d2e3f4a5b/extend/": Response.json({
        ...BASE,
        response_extended: true,
      }),
    });
    await run();
    const user = userEvent.setup();
    const row = within((await screen.findByText("ARCO-0001")).closest("tr") as HTMLElement);
    await user.click(row.getByRole("button", { name: "Ampliar plazo" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Ampliar" }));
    expect(lastPost(api, "/extend/")).toBeUndefined();
    await user.type(dialog.getByRole("textbox", { name: "Justificación" }), "Falta el expediente");
    await user.click(dialog.getByRole("button", { name: "Ampliar" }));
    await waitFor(() => {
      expect(lastPost(api, "/extend/")?.body).toEqual({
        stage: "response",
        justification: "Falta el expediente",
      });
    });
  });

  test("an extension used or a deadline passed is explained, not generic", async () => {
    const { run } = open({
      "POST /api/v1/arco-requests/6b1f6d0e-52a3-4f43-9f43-0c1d2e3f4a5b/extend/": conflict(
        "arco_extension_used",
        { stage: "response" },
      ),
    });
    await run();
    const user = userEvent.setup();
    const row = within((await screen.findByText("ARCO-0001")).closest("tr") as HTMLElement);
    await user.click(row.getByRole("button", { name: "Ampliar plazo" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.type(dialog.getByRole("textbox", { name: "Justificación" }), "Otra vez");
    await user.click(dialog.getByRole("button", { name: "Ampliar" }));
    expect(await dialog.findByText("Esta etapa ya tuvo su ampliación.")).toBeDefined();
  });

  test("communicating the response sends the transition with its reason", async () => {
    const { api, run } = open({
      "POST /api/v1/arco-requests/6b1f6d0e-52a3-4f43-9f43-0c1d2e3f4a5b/transition/": Response.json({
        ...BASE,
        status: "responded",
      }),
    });
    await run();
    const user = userEvent.setup();
    const row = within((await screen.findByText("ARCO-0001")).closest("tr") as HTMLElement);
    await user.click(row.getByRole("button", { name: "Comunicar respuesta" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.type(dialog.getByRole("textbox", { name: /Cómo se comunicó/ }), "Por correo");
    await user.click(dialog.getByRole("button", { name: "Registrar respuesta" }));
    await waitFor(() => {
      expect(lastPost(api, "/transition/")?.body).toEqual({
        status: "responded",
        reason: "Por correo",
      });
    });
  });

  test("the history lists the insert-only events of the request", async () => {
    const { run } = open({
      [`GET /api/v1/arco-requests/${ID}/events/`]: Response.json([
        {
          id: "e1",
          kind: "extension",
          from_status: "",
          to_status: "",
          stage: "response",
          reason: "Falta el expediente",
          previous_due_on: "2026-12-29",
          new_due_on: "2027-01-27",
          created_by_id: "u1",
          created_by_name: "Ana Ruiz",
          created_at: "2026-12-05T10:00:00Z",
        },
      ]),
    });
    await run();
    const user = userEvent.setup();
    const row = within((await screen.findByText("ARCO-0001")).closest("tr") as HTMLElement);
    await user.click(row.getByRole("button", { name: "Historial" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByText("Motivo: Falta el expediente")).toBeDefined();
    expect(dialog.getByText("Por Ana Ruiz")).toBeDefined();
  });

  test("starting a received request is a transition with a required note", async () => {
    const received = { ...BASE, status: "received" };
    const { api, run } = open({
      "GET /api/v1/arco-requests/": Response.json({
        next: null,
        previous: null,
        results: [received],
      }),
      [`POST /api/v1/arco-requests/${ID}/transition/`]: Response.json({
        ...BASE,
        status: "in_progress",
      }),
    });
    await run();
    const user = userEvent.setup();
    const row = within((await screen.findByText("ARCO-0001")).closest("tr") as HTMLElement);
    await user.click(row.getByRole("button", { name: "Empezar" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.type(
      dialog.getByRole("textbox", { name: "Nota de inicio" }),
      "Se pidió el expediente",
    );
    await user.click(dialog.getByRole("button", { name: "Empezar" }));
    await waitFor(() => {
      expect(lastPost(api, "/transition/")?.body).toEqual({
        status: "in_progress",
        reason: "Se pidió el expediente",
      });
    });
  });
});
