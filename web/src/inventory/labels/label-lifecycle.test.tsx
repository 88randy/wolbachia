import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiError } from "../../test/fake-api";
import type { FakeApiRoutes } from "../../test/fake-api";
import { inventoryMe, inventoryPermissions, openInventory } from "../../test/inventory-api";
import { inventoryLot, inventoryPage } from "../../test/inventory-fixtures";
import "../../test/slow-app-flows";

const LOT = "70000000-0000-4000-8000-0000000000c1";
const REASONS = [
  { code: "damaged", label_es: "Dañada", label_en: "Damaged", is_active: true, is_other: false },
  {
    code: "other",
    label_es: "Otro (especificar)",
    label_en: "Other",
    is_active: true,
    is_other: true,
  },
];
const RECEIPTS = [
  {
    id: "r1",
    quantity: 2,
    reason: null,
    reason_text: "",
    created_at: "2026-12-01T16:00:00Z",
    created_by_name: "Ana Pérez",
  },
  {
    id: "r2",
    quantity: 1,
    reason: "other",
    reason_text: "se mojó",
    created_at: "2026-12-02T16:00:00Z",
    created_by_name: "Luis Soto",
  },
];
const me = () => inventoryMe({ permissions: [...inventoryPermissions, "lot.label"] });
const downloads: string[] = [];

beforeEach(() => {
  window.localStorage.clear();
  downloads.length = 0;
  URL.createObjectURL = vi.fn(() => "blob:label");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

function routes(state: "unlabeled" | "printed", extra: FakeApiRoutes = {}): FakeApiRoutes {
  const lot = inventoryLot({ id: LOT, code: "L-0001", label_state: state });
  return {
    "GET /api/v1/lots/": () => Response.json(inventoryPage([lot])),
    [`GET /api/v1/lots/${LOT}/labels/`]: () =>
      new Response("%PDF-1.4", { headers: { "content-type": "application/pdf" } }),
    [`GET /api/v1/lots/${LOT}/label-prints/`]: () => Response.json(inventoryPage(RECEIPTS)),
    "GET /api/v1/catalogs/label-reprint-reason/items/": () => Response.json(inventoryPage(REASONS)),
    ...extra,
  };
}
const open = (state: "unlabeled" | "printed", extra?: FakeApiRoutes) =>
  openInventory({
    path: "/inventory/labels?kind=lot&code=L-0001",
    routes: routes(state, extra),
    me: me(),
  });
const labelRequests = (api: { requests: { path: string }[] }) =>
  api.requests.filter((request) => request.path.includes("/labels/?"));
const queryOf = (path: string) => new URL(path, "https://test.invalid").searchParams;

test("a first print goes through the server with no reason and downloads the PDF", async () => {
  const user = userEvent.setup();
  const { api } = await open("unlabeled");
  await user.click(await screen.findByRole("button", { name: "Imprimir" }));
  expect(await screen.findByText(/Se generó el PDF de L-0001/)).toBeDefined();
  expect(screen.queryByRole("dialog")).toBeNull();
  const [request] = labelRequests(api);
  expect(queryOf(request?.path ?? "").get("quantity")).toBe("1");
  expect(queryOf(request?.path ?? "").has("reason")).toBe(false);
  expect(downloads).toEqual(["L-0001-labels.pdf"]);
});

test("a reprint asks for a reason; 'Otro' needs its text; both are sent and nothing prints before", async () => {
  const user = userEvent.setup();
  const { api } = await open("printed");
  await user.click(await screen.findByRole("button", { name: "Imprimir" }));
  const dialog = await screen.findByRole("dialog", { name: "Reimprimir etiqueta" });
  await user.click(within(dialog).getByRole("button", { name: "Reimprimir" }));
  expect(await within(dialog).findByText("Elige un motivo.")).toBeDefined();
  await user.selectOptions(
    within(dialog).getByRole("combobox", { name: /Motivo/ }),
    "Otro (especificar)",
  );
  await user.click(within(dialog).getByRole("button", { name: "Reimprimir" }));
  expect(await within(dialog).findByText(/Escribe el motivo/)).toBeDefined();
  expect(labelRequests(api)).toHaveLength(0);
  await user.type(within(dialog).getByRole("textbox", { name: /Especifica el motivo/ }), "se mojó");
  await user.click(within(dialog).getByRole("button", { name: "Reimprimir" }));
  await screen.findByText(/Se generó el PDF/);
  const query = queryOf(labelRequests(api)[0]?.path ?? "");
  expect(query.get("reason")).toBe("other");
  expect(query.get("reason_text")).toBe("se mojó");
});

test("the print history lists who, when, how many and the reason of every print", async () => {
  await open("printed");
  const table = await screen.findByRole("table", { name: "Impresiones del lote" });
  expect(within(table).getByText("Ana Pérez")).toBeDefined();
  expect(within(table).getByText("Primera impresión")).toBeDefined();
  expect(within(table).getByText("Otro (especificar): se mojó")).toBeDefined();
});

test("a server refusal of a reprint without reason explains it and does not claim success", async () => {
  const user = userEvent.setup();
  await open("unlabeled", {
    [`GET /api/v1/lots/${LOT}/labels/`]: () => apiError(400, "label_reprint_reason_required"),
  });
  await user.click(await screen.findByRole("button", { name: "Imprimir" }));
  expect(await screen.findByText("Elige un motivo.")).toBeDefined();
  expect(screen.queryByText(/Se generó el PDF/)).toBeNull();
});

const QR = `wbf:1:lot:${LOT}`;

async function scan(state: "unlabeled" | "printed", reply: () => Response) {
  const user = userEvent.setup();
  const opened = await open(state, { "POST /api/v1/labels/applications/": reply });
  const input = await screen.findByRole("textbox", { name: "Escanea la etiqueta del lote" });
  await user.type(input, `${QR}{Enter}`);
  return opened;
}
const application = { id: "a1", code: "L-0001" };

test("scanning the stuck-on label confirms it, sending the QR exactly as read", async () => {
  const { api } = await scan("printed", () => Response.json(application, { status: 201 }));
  expect(await screen.findByText("Etiqueta de L-0001 confirmada.")).toBeDefined();
  const post = api.requests.find((request) => request.method === "POST");
  expect(post?.body).toMatchObject({ code: QR });
  expect((post?.body as { client_uuid: string }).client_uuid).toMatch(/^[0-9a-f-]{36}$/);
});

test("a repeated scan answers 200 and says it was already confirmed", async () => {
  await scan("printed", () => Response.json(application, { status: 200 }));
  expect(await screen.findByText("La etiqueta de L-0001 ya estaba confirmada.")).toBeDefined();
});

test.each([
  [409, "label_not_printed", "Ese lote todavía no tiene etiqueta impresa. Imprímela primero."],
  [404, "not_found", "No encontramos ese código en tu organización."],
])("a scan refused with %s shows its own message", async (status, code, text) => {
  await scan("unlabeled", () => apiError(status, code));
  expect(await screen.findByText(text)).toBeDefined();
  await waitFor(() => {
    expect(screen.queryByText(/confirmada/)).toBeNull();
  });
});
