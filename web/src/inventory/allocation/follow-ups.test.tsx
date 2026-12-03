import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { openInventory } from "../../test/inventory-api";
import { apiError } from "../../test/fake-api";
import {
  inventoryLot,
  inventoryPage,
  inventorySupply,
  INVENTORY_LOCATION,
  INVENTORY_TIME,
} from "../../test/inventory-fixtures";
import {
  allocationMe,
  COURIER_ID,
  DISCREPANCY_ID,
  RECON_ID,
  reasonRoutes,
  reconciliation,
} from "./allocation-fixtures";
import "../../test/slow-app-flows";

const PIECE = "35700000-0000-4000-8000-000000000001";
const LOT = inventoryLot({
  status: "available",
  supply_version: inventorySupply({ identity_kind: "piece", is_biological: false }),
});
const WRITE_OFF = {
  kind: "lot",
  id: RECON_ID,
  lot_id: LOT.id,
  location_id: INVENTORY_LOCATION,
  quantity: "1",
  unit: "piece",
  reason_code: "expired",
  reason: "Expired material",
  date: "2026-11-03",
  owner_id: COURIER_ID,
  created_at: INVENTORY_TIME,
  rpbi_upload_id: null,
  is_voided: false,
  voided_at: null,
  voided_by: null,
  voided_by_name: null,
  void_reason_code: "",
  void_reason: "",
};

/** A server reply the test releases: `requested` settles when the app asks, `release` answers. */
function heldReply(answer: () => Response) {
  let markRequested: () => void = () => undefined;
  let markReleased: () => void = () => undefined;
  const requested = new Promise<void>((resolve) => {
    markRequested = resolve;
  });
  const released = new Promise<void>((resolve) => {
    markReleased = resolve;
  });
  return {
    requested,
    release: () => {
      markReleased();
    },
    reply: async () => {
      markRequested();
      await released;
      return answer();
    },
  };
}

type User = ReturnType<typeof userEvent.setup>;

/** Clicks a save button once the reads behind the draft have unblocked it. */
async function clickWhenEnabled(user: User, name: string) {
  const button = await waitFor(() => {
    const current = screen.getByRole("button", { name });
    expect(current.getAttribute("aria-disabled")).toBeNull();
    return current;
  });
  await user.click(button);
}

function isAssignmentRead(request: { method: string; path: string }) {
  return request.method === "GET" && request.path.startsWith("/api/v1/courier-assignments/?");
}

/** The picker label of a piece: code, lot and unit (never the UUID). */
function pieceLabel(pieceId: string) {
  return `P-000${pieceId.slice(-1)} · ${LOT.code} · piece`;
}

function stockOf(pieces: readonly string[]) {
  return () =>
    Response.json(
      inventoryPage(
        pieces.map((piece_id) => ({
          lot: LOT.id,
          piece_id,
          piece_code: `P-000${piece_id.slice(-1)}`,
          lot_code: LOT.code,
          quantity: "1",
          unit: "piece",
          unit_version_id: RECON_ID,
        })),
      ),
    );
}

test("piece assignment sends one selected piece and retains it after a coded 409", async () => {
  const user = userEvent.setup();
  const stock = heldReply(stockOf([PIECE]));
  const post = heldReply(() => apiError(409, "inventory_state_conflict"));
  const { api } = await openInventory({
    path: "/inventory/assignments/new?date=2026-11-03",
    me: allocationMe(["inventory.allocate"]),
    routes: {
      ...reasonRoutes(),
      "GET /api/v1/lookups/users/": Response.json(
        inventoryPage([{ id: COURIER_ID, display_name: "Luis", is_courier: true }]),
      ),
      "GET /api/v1/courier-assignments/suggestion/": Response.json({
        status: "unavailable",
        lines: [],
      }),
      "GET /api/v1/courier-assignments/": Response.json(inventoryPage([])),
      "GET /api/v1/lots/": Response.json(inventoryPage([LOT])),
      [`GET /api/v1/locations/${INVENTORY_LOCATION}/stock/`]: stock.reply,
      "POST /api/v1/courier-assignments/": post.reply,
    },
  });
  document.cookie = "csrftoken=test-csrf; path=/";
  await user.selectOptions(await screen.findByRole("combobox", { name: "Repartidor" }), "Luis");
  await user.selectOptions(
    await screen.findByRole("combobox", { name: "Almacén de salida" }),
    INVENTORY_LOCATION,
  );
  await user.selectOptions(
    await screen.findByRole("combobox", { name: "Agregar un lote" }),
    LOT.code,
  );
  // The lot's pieces are read once the lot is added.
  await stock.requested;
  stock.release();
  await user.selectOptions(await screen.findByRole("combobox", { name: "Pieza" }), PIECE);
  await clickWhenEnabled(user, "Guardar entrega");
  await post.requested;
  expect(api.requests.find((request) => request.method === "POST")?.body).toMatchObject({
    lines: [{ piece_id: PIECE, quantity: "1", unit_version_id: RECON_ID }],
  });
  post.release();
  await screen.findByText(/Se actualizó la lectura/);
  expect(screen.getByRole("combobox", { name: "Pieza" }).textContent).toContain(pieceLabel(PIECE));
});

test.each([
  { choice: "Conservar mi borrador", keepsDraft: true },
  { choice: "Cargar la versión guardada", keepsDraft: false },
])(
  "a refreshed saved revision after 409 waits for the explicit choice: $choice",
  async ({ choice, keepsDraft }) => {
    const user = userEvent.setup();
    const editedPiece = "35700000-0000-4000-8000-000000000002";
    const remotePiece = "35700000-0000-4000-8000-000000000003";
    const latestPiece = "35700000-0000-4000-8000-000000000004";
    const initial = reconciliation([]).assignment;
    const line = {
      id: RECON_ID,
      lot_id: LOT.id,
      piece_id: PIECE,
      piece_code: "P-0001",
      unit_version_id: RECON_ID,
      quantity: "1",
    };
    let saved = { ...initial, origin_id: INVENTORY_LOCATION, lines: [line] };
    const stock = heldReply(stockOf([PIECE, editedPiece, remotePiece, latestPiece]));
    // The 409 waits until the competing edit is saved, so no refetch can race the conflict.
    const conflict = heldReply(() => apiError(409, "inventory_state_conflict"));
    const { api, app } = await openInventory({
      path: "/inventory/assignments/new?date=2026-11-03",
      me: allocationMe(["inventory.allocate"]),
      routes: {
        ...reasonRoutes(),
        "GET /api/v1/lookups/users/": Response.json(
          inventoryPage([{ id: COURIER_ID, display_name: "Luis", is_courier: true }]),
        ),
        "GET /api/v1/courier-assignments/suggestion/": Response.json({
          status: "unavailable",
          lines: [],
        }),
        "GET /api/v1/courier-assignments/": () => Response.json(inventoryPage([saved])),
        "GET /api/v1/lots/": Response.json(inventoryPage([LOT])),
        [`GET /api/v1/locations/${INVENTORY_LOCATION}/stock/`]: stock.reply,
        [`PATCH /api/v1/courier-assignments/${RECON_ID}/`]: () => {
          saved = {
            ...saved,
            revision: 2,
            lines: [{ ...line, piece_id: remotePiece, piece_code: "P-0003" }],
          };
          return conflict.reply();
        },
      },
    });
    document.cookie = "csrftoken=test-csrf; path=/";
    await user.selectOptions(await screen.findByRole("combobox", { name: "Repartidor" }), "Luis");
    await stock.requested;
    stock.release();
    await user.selectOptions(await screen.findByRole("combobox", { name: "Pieza" }), editedPiece);
    await clickWhenEnabled(user, "Guardar cambios");
    await conflict.requested;
    const readsBefore = api.requests.filter(isAssignmentRead).length;
    conflict.release();
    // The rejected command refreshes the saved delivery itself; wait for that read first.
    await waitFor(() => {
      expect(api.requests.filter(isAssignmentRead).length).toBeGreaterThan(readsBefore);
    });
    await act(async () => {
      await app.queryClient.refetchQueries({
        predicate: (query) => query.queryKey.includes("assignment"),
      });
    });
    await screen.findByText("Versión 2");
    expect(screen.getByRole("combobox", { name: "Pieza" }).textContent).toContain(
      pieceLabel(editedPiece),
    );
    const notice = await screen.findByRole("region", {
      name: "Elige cómo continuar con tu borrador",
    });
    expect(within(notice).getByText(/P-0003/)).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(api.requests.filter((request) => request.method === "PATCH")).toHaveLength(1);
    expect(api.requests.find((request) => request.method === "PATCH")?.body).toHaveProperty(
      "expected_revision",
      1,
    );
    saved = {
      ...saved,
      revision: 3,
      lines: [{ ...line, piece_id: latestPiece, piece_code: "P-0004" }],
    };
    await act(async () => {
      await app.queryClient.refetchQueries({
        predicate: (query) => query.queryKey.includes("assignment"),
      });
    });
    await screen.findByText("Versión 3");
    expect(within(notice).getByText(/P-0004/)).toBeDefined();
    await user.click(within(notice).getByRole("button", { name: choice }));
    expect(
      screen.queryByRole("region", { name: "Elige cómo continuar con tu borrador" }),
    ).toBeNull();
    expect(screen.getByRole("combobox", { name: "Pieza" }).textContent).toContain(
      pieceLabel(keepsDraft ? editedPiece : latestPiece),
    );
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => {
      const writes = api.requests.filter((request) => request.method === "PATCH");
      expect(writes[1]?.body).toMatchObject({
        expected_revision: 3,
        lines: [{ piece_id: keepsDraft ? editedPiece : latestPiece }],
      });
    });
  },
);

test("write-offs hide voided rows by default and show the retained void author and reason", async () => {
  const user = userEvent.setup();
  const voided = {
    ...WRITE_OFF,
    is_voided: true,
    voided_at: INVENTORY_TIME,
    voided_by_name: "Synthetic supervisor",
    void_reason_code: "other",
    void_reason: "Incorrect source material",
  };
  const { api } = await openInventory({
    path: "/inventory/write-offs",
    me: allocationMe(["inventory.write_off"]),
    routes: {
      ...reasonRoutes(),
      "GET /api/v1/write-offs/": (request) =>
        Response.json(inventoryPage(request.path.includes("include_voided=true") ? [voided] : [])),
    },
  });
  expect(await screen.findByText("Aquí todavía no hay registros")).toBeDefined();
  await user.click(screen.getByRole("button", { name: /^Filtros$/ }));
  const include = screen.getByRole("switch", { name: "Incluir anulados" });
  expect((include as HTMLInputElement).checked).toBe(false);
  await user.click(include);
  expect(await screen.findByText("Anuló: Synthetic supervisor")).toBeDefined();
  expect(screen.getByText("Motivo: Incorrect source material")).toBeDefined();
  const row = screen.getByText("Anulado").closest("tr");
  expect(row?.className).toContain("voided");
  expect(api.requests.some((request) => request.path.includes("include_voided=false"))).toBe(true);
});

test("the piece write-off picker submits its selected stock identity and unit", async () => {
  const user = userEvent.setup();
  const { api } = await openInventory({
    path: "/inventory/write-offs",
    me: allocationMe(["inventory.write_off"]),
    routes: {
      ...reasonRoutes(),
      "GET /api/v1/write-offs/": Response.json(inventoryPage([])),
      "GET /api/v1/lots/": Response.json(inventoryPage([LOT])),
      [`GET /api/v1/locations/${INVENTORY_LOCATION}/stock/`]: Response.json(
        inventoryPage([
          { lot: LOT.id, piece_id: PIECE, quantity: "1", unit: "piece", unit_version_id: RECON_ID },
        ]),
      ),
      "POST /api/v1/inventory-intents/": Response.json(
        { intent: { id: RECON_ID } },
        { status: 201 },
      ),
      "POST /api/v1/write-offs/": Response.json({ write_off: WRITE_OFF }, { status: 201 }),
    },
  });
  document.cookie = "csrftoken=test-csrf; path=/";
  await user.click(await screen.findByRole("button", { name: "Registrar una baja" }));
  await user.type(
    await screen.findByRole("textbox", { name: "Código del lote o la bolsa" }),
    "LOT-01{Enter}",
  );
  await user.selectOptions(await screen.findByRole("combobox", { name: "Pieza" }), PIECE);
  await user.selectOptions(screen.getByRole("combobox", { name: "Motivo" }), "expired");
  await user.click(screen.getByRole("button", { name: "Dar de baja" }));
  await screen.findByText("Baja registrada.");
  expect(
    api.requests.find((request) => request.path === "/api/v1/inventory-intents/")?.body,
  ).toMatchObject({
    piece_id: PIECE,
    unit_version_id: RECON_ID,
    quantity: "1",
  });
});

test("voiding a write-off requires a reason and sends the kind with an idempotent command", async () => {
  const user = userEvent.setup();
  const { api } = await openInventory({
    path: "/inventory/write-offs",
    me: allocationMe(["inventory.write_off"]),
    routes: {
      ...reasonRoutes(),
      "GET /api/v1/write-offs/": Response.json(inventoryPage([WRITE_OFF])),
      [`POST /api/v1/write-offs/${RECON_ID}/void/`]: Response.json({
        write_off: { ...WRITE_OFF, is_voided: true },
      }),
    },
  });
  document.cookie = "csrftoken=test-csrf; path=/";
  await user.click(await screen.findByRole("button", { name: "Más opciones" }));
  await user.click(await screen.findByRole("menuitem", { name: "Anular baja" }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: /^Anular$/ }));
  expect(api.requests.some((request) => request.method === "POST")).toBe(false);
  await user.selectOptions(
    within(dialog).getByRole("combobox", { name: /Motivo de anulación/ }),
    "duplicate",
  );
  const note = within(dialog).getByRole("textbox", { name: /Detalle/ });
  await user.type(note, "a a a a a a");
  expect(
    within(dialog)
      .getByRole("button", { name: /^Anular$/ })
      .getAttribute("aria-disabled"),
  ).toBe("true");
  await user.clear(note);
  await user.type(
    within(dialog).getByRole("textbox", { name: /Detalle/ }),
    "Incorrect source material",
  );
  await user.click(within(dialog).getByRole("button", { name: /^Anular$/ }));
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  const request = api.requests.find((item) => item.method === "POST");
  expect(request?.path).toBe(`/api/v1/write-offs/${RECON_ID}/void/?kind=lot`);
  expect(request?.body).toHaveProperty("command_id");
  expect(request?.body).toMatchObject({
    reason_code: "duplicate",
    reason: "Incorrect source material",
  });
});

test("a closed supply discrepancy deep link reads the real supply source without transfer permission", async () => {
  const record = {
    id: DISCREPANCY_ID,
    code: "SD-0001",
    status: "closed",
    reconciliation_id: RECON_ID,
    assignment_id: RECON_ID,
    frame_id: RECON_ID,
    reasons: [{ reason: "unexplained_difference", assignment_line_id: RECON_ID }],
    created_at: INVENTORY_TIME,
    closed_at: INVENTORY_TIME,
  };
  const { api } = await openInventory({
    path: "/inventory/discrepancies/SD-0001",
    me: allocationMe(["inventory.reconcile"]),
    routes: {
      "GET /api/v1/supply-discrepancies/": Response.json(inventoryPage([record])),
      [`GET /api/v1/supply-discrepancies/${DISCREPANCY_ID}/`]: Response.json(record),
    },
  });
  expect(await screen.findByRole("heading", { name: "SD-0001", level: 1 })).toBeDefined();
  expect(screen.getByText("Cerrada", { selector: "span" })).toBeDefined();
  expect(screen.queryByRole("button", { name: /Cerrar|Justificar/ })).toBeNull();
  expect(api.requests.some((request) => request.path.startsWith("/api/v1/discrepancies/"))).toBe(
    false,
  );
});

test("an uncertain write-off void locks its original reason and explicit retry resends the same command", async () => {
  const user = userEvent.setup();
  let completeFirst: (reply: Response) => void = () => undefined;
  const firstReply = new Promise<Response>((resolve) => {
    completeFirst = resolve;
  });
  let hasSubmitted = false;
  const { api } = await openInventory({
    path: "/inventory/write-offs",
    me: allocationMe(["inventory.write_off"]),
    routes: {
      ...reasonRoutes(),
      "GET /api/v1/write-offs/": Response.json(inventoryPage([WRITE_OFF])),
      [`POST /api/v1/write-offs/${RECON_ID}/void/`]: () => {
        if (hasSubmitted) return Response.json({ write_off: { ...WRITE_OFF, is_voided: true } });
        hasSubmitted = true;
        return firstReply;
      },
    },
  });
  document.cookie = "csrftoken=test-csrf; path=/";
  await user.click(await screen.findByRole("button", { name: "Más opciones" }));
  await user.click(await screen.findByRole("menuitem", { name: "Anular baja" }));
  const dialog = await screen.findByRole("dialog");
  const reason = within(dialog).getByRole<HTMLSelectElement>("combobox", {
    name: /Motivo de anulación/,
  });
  const note = within(dialog).getByRole<HTMLTextAreaElement>("textbox", { name: /Detalle/ });
  await user.selectOptions(reason, "duplicate");
  await user.type(note, "Original source material");
  await user.click(within(dialog).getByRole("button", { name: /^Anular$/ }));
  try {
    expect(note.readOnly).toBe(true);
    expect(reason.disabled).toBe(true);
  } finally {
    completeFirst(apiError(503, "server_error"));
  }
  await within(dialog).findByRole("alert");
  expect(note.readOnly).toBe(true);
  expect(
    within(dialog).getByText(/Reintentar enviará el motivo y el detalle originales/),
  ).toBeDefined();
  await user.type(note, "A different reason");
  expect(note.value).toBe("Original source material");
  expect(reason.disabled).toBe(true);
  expect(api.requests.filter((request) => request.method === "POST")).toHaveLength(1);
  await user.click(within(dialog).getByRole("button", { name: /^Anular$/ }));
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  const posts = api.requests.filter((request) => request.method === "POST");
  expect(posts).toHaveLength(2);
  expect(posts[1]?.body).toEqual(posts[0]?.body);
  expect(posts[1]?.body).toMatchObject({
    reason_code: "duplicate",
    reason: "Original source material",
  });
});
