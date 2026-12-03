import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import type { Schemas } from "@wolbachia/api-client";
import { createFakeApi, makeMe, makeVoidReasonItems, apiError } from "../../test/fake-api";
import type { FakeApiRoutes } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";
import { invalidateOrgScoped } from "../../session/org-scoped-query";
import { pinToday } from "../../test/pin-today";

pinToday("2026-12-01T12:00:00Z");

const ID = "00000000-0000-4000-8000-000000000160";
const LIST = "GET /api/v1/review-items/";
const DETAIL = `GET /api/v1/review-items/${ID}/`;
const ACCEPT = `POST /api/v1/review-items/${ID}/accept/`;
const permissions = ["review_item.read", "review_item.decide", "incident.create"];
function review(overrides: Partial<Schemas["ReviewItemDetail"]> = {}): Schemas["ReviewItemDetail"] {
  return {
    id: ID,
    event_id: ID,
    event_type: "release.capture",
    kind: "rejected",
    code: "permit_expired",
    params: {},
    courier: ID,
    device: ID,
    created_at: "2026-11-01T12:00:00Z",
    ingest_status: "rejected",
    decision_state: {
      revision: 0,
      kind: "pending",
      latest_kind: null,
      audit_only: false,
      terminal: false,
    },
    evaluation: {
      can_accept: false,
      blockers: ["permit_expired"],
      legacy_state: "none",
      subjects: [],
      scope_resolved: true,
      authority_proof_ids: [],
    },
    original_event: {
      envelope: { id: ID },
      payload: { point_code: "P-160" },
      server_received_at: "2026-11-01T12:00:00Z",
      clock_skew_seconds: 0,
      voided_at: null,
      provenance: {
        snapshot_id: null,
        policy_version: null,
        point_version_id: null,
        rule_version_ids: {},
        rule_values: {},
        fuel_baseline_id: null,
        fuel_context_available: null,
      },
    },
    timeline: [],
    ...overrides,
  };
}
async function open(
  routes: FakeApiRoutes = {},
  me = makeMe({
    permissions,
    scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "all", ids: [] } },
  }),
  path = `/operations/reviews?peek=${ID}`,
) {
  const api = createFakeApi({
    "GET /api/v1/me/": () => Response.json(me),
    [LIST]: () => Response.json({ count: 1, next: null, previous: null, results: [row()] }),
    [DETAIL]: () => Response.json(review()),
    ...routes,
  });
  const app = await renderApp({ path, fetch: api.fetch });
  return { api, app };
}
function listPaths(api: { requests: { method: string; path: string }[] }): string[] {
  return api.requests
    .filter(
      (request) => request.method === "GET" && request.path.startsWith("/api/v1/review-items/?"),
    )
    .map((request) => request.path);
}

test("a rejected release retains original evidence and never offers acceptance past its safety blocker", async () => {
  const { api } = await open();
  await screen.findByRole("heading", { name: "Registro original y decisiones" });
  await userEvent.type(
    await screen.findByLabelText("Motivo de la decisión"),
    "Review original evidence",
  );
  expect(screen.getByRole("button", { name: "Aceptar" }).hasAttribute("disabled")).toBe(true);
  await userEvent.click(screen.getByText("Captura, evidencia y procedencia originales"));
  // Raw payload values are no longer printed: the original facts are plain-language labels.
  expect(screen.getByText("Captura manual")).toBeDefined();
  expect(screen.queryByText(/P-160/)).toBeNull();
  expect(screen.getByText(/permit_expired/, { selector: "li" })).toBeDefined();
  expect(api.requests.filter((request) => request.method === "POST")).toHaveLength(0);
});

test("409 retains reason, refreshes original and current evidence, and requires a deliberate new revision", async () => {
  const initial = review({
    evaluation: { ...review().evaluation, can_accept: true, blockers: [] },
  });
  const { api } = await open({
    [DETAIL]: Response.json(initial),
    [ACCEPT]: apiError(409, "review_revision_conflict"),
  });
  const input = await screen.findByLabelText("Motivo de la decisión");
  await userEvent.type(input, "Review original evidence");
  await userEvent.click(screen.getByRole("button", { name: "Aceptar" }));
  await userEvent.click(screen.getAllByRole("button", { name: "Aceptar" }).at(-1) as HTMLElement);
  await screen.findByText("Alguien más cambió esta revisión; actualiza antes de decidir");
  expect((input as HTMLInputElement).value).toBe("Review original evidence");
  const current = { ...initial, decision_state: { ...initial.decision_state, revision: 2 } };
  api.setRoute(DETAIL, Response.json(current));
  await userEvent.click(screen.getByRole("button", { name: "Actualizar evidencia vigente" }));
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Aceptar" }).hasAttribute("disabled")).toBe(false);
  });
  expect(api.requests.filter((request) => request.method === "POST")).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: "Aceptar" }));
  await userEvent.click(screen.getAllByRole("button", { name: "Aceptar" }).at(-1) as HTMLElement);
  await waitFor(() => {
    expect(api.requests.filter((request) => request.method === "POST")).toHaveLength(2);
  });
  expect(api.requests.filter((request) => request.method === "POST").at(-1)?.body).toEqual({
    reason: "Review original evidence",
    expected_revision: 2,
  });
});

test("a blocked accept shows the first blocked_by reason, not the generic review code", async () => {
  const initial = review({
    evaluation: { ...review().evaluation, can_accept: true, blockers: [] },
  });
  await open({
    [DETAIL]: Response.json(initial),
    [ACCEPT]: Response.json(
      {
        code: "review_blocked",
        detail: "Fake review_blocked.",
        blocked_by: [{ reason: "capture_context_changed", unblocked_by_role: "admin" }],
      },
      { status: 409 },
    ),
  });
  await userEvent.type(await screen.findByLabelText("Motivo de la decisión"), "Placement verified");
  await userEvent.click(screen.getByRole("button", { name: "Aceptar" }));
  await userEvent.click(screen.getAllByRole("button", { name: "Aceptar" }).at(-1) as HTMLElement);
  await screen.findByText(
    "Las reglas o el punto cambiaron desde la captura y ya no se puede aceptar tal como se hizo. Puedes anularla con motivo.",
  );
});

test("scope loss removes old results and prevents an inaccessible deep link from reading or deciding", async () => {
  const { api, app } = await open();
  await screen.findByLabelText("Motivo de la decisión");
  const count = api.requests.filter((request) => request.path.includes("review-items")).length;
  api.setRoute(
    "GET /api/v1/me/",
    Response.json(
      makeMe({
        permissions,
        scope: {
          centers: { mode: "selected", ids: [] },
          quadrants: { mode: "all", ids: [] },
        },
      }),
    ),
  );
  await act(async () => {
    await app.queryClient.invalidateQueries({ queryKey: ["me"] });
  });
  await screen.findByText(/Esta vista requiere permiso/);
  expect(screen.queryByLabelText("Motivo de la decisión")).toBeNull();
  expect(api.requests.filter((request) => request.path.includes("review-items"))).toHaveLength(
    count,
  );
  await act(async () => {
    await invalidateOrgScoped(app.queryClient, "reviews");
  });
  expect(api.requests.filter((request) => request.method === "POST")).toHaveLength(0);
});

test("forbidden decisions are hidden and unknown or foreign reviews show the same unavailable state", async () => {
  await open(
    { [DETAIL]: apiError(404, "not_found") },
    makeMe({
      permissions: ["review_item.read"],
      scope: {
        centers: { mode: "all", ids: [] },
        quadrants: { mode: "all", ids: [] },
      },
    }),
  );
  await screen.findByRole("alert");
  expect(screen.queryByLabelText("Motivo de la decisión")).toBeNull();
  expect(screen.queryByRole("button", { name: "Aceptar" })).toBeNull();
});

function row(overrides: Partial<Schemas["ReviewItem"]> = {}): Schemas["ReviewItem"] {
  return { ...review(), decision_state: "pending", ...overrides };
}

test("the queue shows each decision and lists pending items by default; 'all' drops the filter", async () => {
  const rows = [row(), row({ id: `${ID.slice(0, -1)}1`, decision_state: "accepted" })];
  const { api } = await open({
    [LIST]: () => Response.json({ count: 2, next: null, previous: null, results: rows }),
  });
  const table = within(await screen.findByRole("table"));
  expect(await table.findByText("Pendiente")).toBeDefined();
  expect(table.getByText("Aceptado")).toBeDefined();
  expect(table.getByRole("columnheader", { name: "Decisión" })).toBeDefined();
  expect(screen.getByText("Pendiente (predeterminado)")).toBeDefined();
  expect(listPaths(api).at(-1)).toContain("decision_state=pending");
});

test("the 'all' decision filter asks the server for every review item", async () => {
  const { api } = await open({}, undefined, "/operations/reviews?decision_state=all");
  await screen.findByRole("table");
  expect(listPaths(api).length).toBeGreaterThan(0);
  expect(listPaths(api).some((path) => path.includes("decision_state"))).toBe(false);
});

test("a definitive list denial hides previously accepted rows during refresh", async () => {
  const { api, app } = await open();
  await screen.findByRole("link", { name: "Requiere revisión" });
  api.setRoute(LIST, apiError(403, "permission_denied"));
  await act(async () => {
    await invalidateOrgScoped(app.queryClient, "reviews");
  });
  await screen.findByRole("alert");
  expect(screen.queryByRole("link", { name: "Requiere revisión" })).toBeNull();
});

test.each([503, 403, 404])(
  "a confirmed receipt survives transient failure but retires on access denial: %s",
  async (status) => {
    const initial = review({
      evaluation: { ...review().evaluation, can_accept: true, blockers: [] },
    });
    const receipt: Schemas["ReviewDecision"] = {
      id: ID,
      review_item: ID,
      revision: 1,
      expected_revision: 0,
      is_terminal: true,
      decision_state: "accepted",
      audit_only: false,
      kind: "accept",
      reason: "Confirmed reason retained",
      evidence_ids: [],
      evaluation: initial.evaluation,
      created_by: ID,
      created_at: initial.created_at,
      safety_disposition: null,
      incident_id: null,
      effect_receipt: {
        id: ID,
        source_event: ID,
        decision: ID,
        mode: "applied_review",
        payload_sha256: "test-hash",
        handler_version: "test-v1",
        materialization: { point_code: "P-160" },
        authority_proofs: [],
        observations: {},
        created_by: ID,
        created_at: initial.created_at,
      },
    };
    const { api } = await open({ [DETAIL]: Response.json(initial) });
    api.setRoute(ACCEPT, () => {
      api.setRoute(DETAIL, apiError(status, "unavailable"));
      return Response.json(receipt, { status: 201 });
    });
    await userEvent.type(await screen.findByLabelText("Motivo de la decisión"), receipt.reason);
    await userEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    await userEvent.click(screen.getAllByRole("button", { name: "Aceptar" }).at(-1) as HTMLElement);
    await screen.findByRole("alert");
    if (status === 503) {
      expect(screen.getByText(receipt.reason)).toBeDefined();
      // Who confirmed the effect is in plain view; the sealed hash waits behind the receipt.
      expect(screen.getByText(/^Efecto confirmado por/)).toBeDefined();
      expect(screen.queryByText("test-hash")).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: "Recibo del efecto confirmado" }));
      expect(screen.getByText("test-hash")).toBeDefined();
      expect(screen.getByRole("button", { name: "Copiar huella" })).toBeDefined();
    } else {
      expect(screen.queryByText(receipt.reason)).toBeNull();
      expect(screen.queryByText(/^Efecto confirmado por/)).toBeNull();
      expect(screen.queryByRole("button", { name: "Recibo del efecto confirmado" })).toBeNull();
      expect(screen.queryByLabelText("Motivo de la decisión")).toBeNull();
    }
    expect(api.requests.filter((request) => request.method === "POST")).toHaveLength(1);
  },
);

test("a nonempty scope change purges a denied private reason and old cached evidence", async () => {
  const { api, app } = await open();
  await userEvent.type(
    await screen.findByLabelText("Motivo de la decisión"),
    "Private original reason",
  );
  api.setRoute(DETAIL, () => apiError(404, "not_found"));
  api.setRoute("GET /api/v1/me/", () =>
    Response.json(
      makeMe({
        permissions,
        scope: {
          centers: { mode: "selected", ids: ["other-center"] },
          quadrants: { mode: "all", ids: [] },
        },
      }),
    ),
  );
  await act(async () => {
    await app.queryClient.invalidateQueries({ queryKey: ["me"] });
  });
  await waitFor(() => {
    const record = within(screen.getByRole("dialog", { name: "Registro original y decisiones" }));
    expect(record.getByRole("alert")).toBeDefined();
  });
  expect(screen.queryByLabelText("Motivo de la decisión")).toBeNull();
  api.setRoute(DETAIL, () => Response.json(review()));
  const currentRecord = within(
    screen.getByRole("dialog", { name: "Registro original y decisiones" }),
  );
  await userEvent.click(
    currentRecord.getByRole("button", { name: "Actualizar evidencia vigente" }),
  );
  const input = await screen.findByLabelText<HTMLInputElement>("Motivo de la decisión");
  expect(input.value).toBe("");
});

function finalDecision(kind: "accept" | "void"): Schemas["ReviewDecision"] {
  const state = kind === "accept" ? "accepted" : "voided";
  return {
    id: ID,
    review_item: ID,
    revision: 1,
    expected_revision: 0,
    is_terminal: true,
    decision_state: state,
    audit_only: false,
    kind,
    reason: "Final reason",
    evidence_ids: [],
    evaluation: review().evaluation,
    created_by: ID,
    created_by_name: "Ana Supervisora",
    created_at: "2026-12-01T18:00:00Z",
    safety_disposition: null,
    incident_id: null,
    effect_receipt: null,
  };
}

async function expectDecisionsExplained(text: RegExp) {
  const reason = await screen.findByText(text);
  for (const name of ["Aceptar", "Anular con motivo", "Abrir incidente"]) {
    const button = screen.getByRole("button", { name });
    expect(button.hasAttribute("disabled") || button.getAttribute("aria-disabled") === "true").toBe(
      true,
    );
    expect(button.getAttribute("aria-describedby")).toBe(reason.id);
  }
}

test.each([
  ["accept", /decisión final \(Aceptado por Ana Supervisora, .*2026.*\)/],
  ["void", /decisión final \(Anulado por Ana Supervisora, .*2026.*\)/],
] as const)("a terminal %s explains why every decision is disabled", async (kind, text) => {
  const decision = finalDecision(kind);
  await open({
    [DETAIL]: Response.json(
      review({
        decision_state: {
          revision: 1,
          kind: decision.decision_state,
          latest_kind: kind,
          audit_only: false,
          terminal: true,
        },
        timeline: [decision],
      }),
    ),
  });
  await expectDecisionsExplained(text);
});

test("a terminal review without a timeline entry still explains the block", async () => {
  await open({
    [DETAIL]: Response.json(
      review({
        decision_state: {
          revision: 1,
          kind: "accepted",
          latest_kind: "accept",
          audit_only: false,
          terminal: true,
        },
      }),
    ),
  });
  await expectDecisionsExplained(/^Esta revisión ya tiene una decisión final \(Aceptado\)/);
});

test("a short reason explains the block and clears it once valid", async () => {
  await open({
    [DETAIL]: Response.json(
      review({ evaluation: { ...review().evaluation, can_accept: true, blockers: [] } }),
    ),
  });
  await expectDecisionsExplained(/Escribe el motivo de la decisión/);
  await userEvent.type(screen.getByLabelText("Motivo de la decisión"), "Review original evidence");
  await waitFor(() => {
    expect(screen.queryByText(/Escribe el motivo de la decisión/)).toBeNull();
  });
  expect(screen.getByRole("button", { name: "Aceptar" }).hasAttribute("aria-describedby")).toBe(
    false,
  );
});

test("after a conflict the buttons say to refresh the evidence", async () => {
  await open({
    [DETAIL]: Response.json(
      review({ evaluation: { ...review().evaluation, can_accept: true, blockers: [] } }),
    ),
    [ACCEPT]: apiError(409, "review_revision_conflict"),
  });
  await userEvent.type(
    await screen.findByLabelText("Motivo de la decisión"),
    "Review original evidence",
  );
  await userEvent.click(screen.getByRole("button", { name: "Aceptar" }));
  await userEvent.click(screen.getAllByRole("button", { name: "Aceptar" }).at(-1) as HTMLElement);
  await expectDecisionsExplained(/Usa Actualizar evidencia vigente/);
});

test("a motorcycle change in review shows both motorcycles, the reason and the severe check", async () => {
  await open({
    [DETAIL]: Response.json(
      review({
        event_type: "shift.motorcycle_change",
        kind: "in_review",
        code: "severe_check",
        original_event: {
          ...review().original_event,
          payload: {
            from_motorcycle_code: "M-DEMO-01",
            from_odometer_km: 1200,
            to_motorcycle_code: "M-DEMO-02",
            to_odometer_km: 800,
            reason_code: "breakdown",
            note: "",
            to_checks: [{ item: "brakes", result: "severe" }],
          },
        },
      }),
    ),
  });
  await screen.findByRole("heading", { name: "Cambio de moto" });
  expect(screen.getByText(/M-DEMO-01/)).toBeDefined();
  expect(screen.getByText(/M-DEMO-02/)).toBeDefined();
  expect(screen.getByText("Avería mecánica")).toBeDefined();
  expect(screen.getByText("Fallas graves: 1")).toBeDefined();
  expect(screen.getByText("Revisión con falla grave")).toBeDefined();
});

test("an early capture shows its due date and reason in the queue and in the detail (#391)", async () => {
  const early = (reasonCode: string | null, payload: Record<string, unknown> = {}) =>
    review({
      event_type: "ovitrap.check",
      kind: "in_review",
      code: "capture_before_due",
      params: { due_date: "2026-02-05", reason_code: reasonCode },
      original_event: { ...review().original_event, payload },
    });
  await open({
    [LIST]: () =>
      Response.json({
        count: 1,
        next: null,
        previous: null,
        results: [{ ...early(null), decision_state: "pending" }],
      }),
    [DETAIL]: Response.json(early("other", { early_reason_note: "Portón cerrado" })),
  });
  const table = within(await screen.findByRole("table"));
  expect(table.getByText(/Programada: 5 feb 2026 · Sin motivo/)).toBeDefined();
  const section = within(
    (await screen.findByRole("heading", { name: "Captura anticipada" })).closest(
      "section",
    ) as HTMLElement,
  );
  expect(section.getByText(/5 feb 2026/)).toBeDefined();
  expect(section.getByText("Otro motivo")).toBeDefined();
  expect(section.getByText("Portón cerrado")).toBeDefined();
});

test("a void decision shows the catalog label of its reason, not the stored code", async () => {
  const decision = { ...finalDecision("void"), reason: "No procede\nduplicate: dos veces" };
  await open({
    "GET /api/v1/catalogs/void-reason/items/": Response.json({
      count: 3,
      next: null,
      previous: null,
      results: makeVoidReasonItems(),
    }),
    [DETAIL]: Response.json(
      review({
        decision_state: {
          revision: 1,
          kind: "voided",
          latest_kind: "void",
          audit_only: false,
          terminal: true,
        },
        timeline: [decision],
      }),
    ),
  });
  expect(await screen.findByText(/Capturado dos veces: dos veces/)).toBeDefined();
  expect(screen.queryByText(/duplicate:/)).toBeNull();
});

test("the void dialog names the event in words, never the UUID", async () => {
  await open({ [DETAIL]: Response.json(review({ event_type: "ovitrap.replace" })) });
  await userEvent.type(await screen.findByLabelText("Motivo de la decisión"), "Wrong record");
  await userEvent.click(screen.getByRole("button", { name: "Anular con motivo" }));
  const dialog = await screen.findByRole("dialog", { name: "Anular Ovitrampa reemplazada" });
  expect(dialog.textContent).not.toContain(ID);
});
