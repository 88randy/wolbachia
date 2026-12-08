import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { messages } from "@wolbachia/i18n";
import type { Schemas } from "@wolbachia/api-client";
import { inventoryMe, openInventory } from "../../../test/inventory-api";
import { inventoryPage } from "../../../test/inventory-fixtures";
import type { FakeApiRoutes } from "../../../test/fake-api";
import { apiError } from "../../../test/fake-api";
import {
  preparationLocations,
  preparationStock,
  PREPARATION_DESTINATION,
  PREPARATION_ORIGIN,
} from "./preparation-fixtures";
import "../../../test/slow-app-flows";

const es = messages["es-MX"];
const locationsPath = "/api/v1/transfers/preparation-locations/";
const stockPath = "/api/v1/transfers/preparation-stock/";
type Choice = Schemas["TransferPreparationStock"];
const me = () => inventoryMe({ permissions: ["transfer.create"] });
const pieceTwo: Choice = {
  ...preparationStock,
  piece_id: "33700000-0000-4000-8000-0000000000a2",
  piece_code: "OT-338",
  piece_ordinal: 2,
};
const bulk: Choice = {
  ...preparationStock,
  lot_id: "33700000-0000-4000-8000-0000000000b1",
  lot_code: "L-500",
  piece_id: null,
  piece_code: null,
  piece_ordinal: null,
  available: "20.000000",
};
const empty: Choice = {
  ...bulk,
  lot_id: "33700000-0000-4000-8000-0000000000b2",
  lot_code: "L-600",
  available: "0.000000",
  blocked_by: [{ code: "transfer_insufficient_stock", params: {} }],
};
const catalog = [preparationStock, pieceTwo, bulk, empty];
const searchOf = (path: string) => new URL(path, "https://test.invalid").searchParams.get("search");

function stockAnswer(path: string, rows: Choice[] = catalog): Response {
  const search = (searchOf(path) ?? "").toLowerCase();
  const hits = rows.filter((row) =>
    [row.lot_code, row.piece_code ?? ""].some((code) => code.toLowerCase().includes(search)),
  );
  return Response.json(inventoryPage(hits));
}
async function openScan(routes: FakeApiRoutes = {}) {
  const opened = await openInventory({
    path: "/inventory/transfers/new",
    me: me(),
    routes: {
      [`GET ${locationsPath}`]: () => Response.json(inventoryPage(preparationLocations)),
      [`GET ${stockPath}`]: (request) => stockAnswer(request.path),
      ...routes,
    },
  });
  await pickRoute();
  const input = await screen.findByRole<HTMLInputElement>("textbox", {
    name: es["transfers.new.scanLabel"],
  });
  return { ...opened, input };
}
async function pickRoute() {
  for (const [name, option] of [
    [es["transfers.new.origin"], "Origin warehouse · WH-337"],
    [es["transfers.new.destination"], "Destination warehouse · DST-337"],
  ] as const) {
    const trigger = await screen.findByRole("combobox", { name });
    await userEvent.click(trigger);
    const popup = document.getElementById(trigger.getAttribute("aria-controls") ?? "");
    if (!popup) throw new Error("The picker must own its popup");
    await userEvent.click(await within(popup).findByRole("option", { name: option }));
  }
}
const list = () => screen.getByRole("list", { name: es["transfers.new.section.items"] });
const stockReads = (api: { requests: { path: string }[] }, code: string) =>
  api.requests.filter((r) => r.path.startsWith(stockPath) && searchOf(r.path) === code);

test("a keyboard-wedge scan adds the exact piece, keeps the input focused and ready for the next", async () => {
  const { api, input } = await openScan();
  await userEvent.type(input, "wbf:1:paddle:OT-337{Enter}");
  await within(list()).findByText(/OT-337/);
  expect(input.value).toBe("");
  expect(document.activeElement).toBe(input);
  expect(stockReads(api, "OT-337")).toHaveLength(1);
  const read = new URL(stockReads(api, "OT-337")[0]?.path ?? "", "https://test.invalid");
  expect(read.searchParams.get("origin")).toBe(PREPARATION_ORIGIN);
  expect(read.searchParams.get("destination")).toBe(PREPARATION_DESTINATION);
  expect(await screen.findByText(/Agregado: /)).toBeTruthy();
});

test("rapid scans are queued: one request each, in reading order, none lost", async () => {
  const gates = new Map<string, (response: Response) => void>();
  const order: string[] = [];
  const { input } = await openScan({
    [`GET ${stockPath}`]: (request) => {
      const code = searchOf(request.path) ?? "";
      if (code === "") return Response.json(inventoryPage(catalog));
      order.push(code);
      return new Promise<Response>((resolve) => {
        gates.set(code, resolve);
      });
    },
  });
  await userEvent.type(input, "OT-337{Enter}OT-338{Enter}L-500{Enter}");
  await waitFor(() => {
    expect(order).toEqual(["OT-337"]);
  });
  expect(
    await screen.findByText(es["transfers.new.scanWaiting"].replace("{count}", "2")),
  ).toBeTruthy();
  for (const [code, row] of [
    ["OT-337", preparationStock],
    ["OT-338", pieceTwo],
    ["L-500", bulk],
  ] as const) {
    await waitFor(() => {
      expect(gates.has(code)).toBe(true);
    });
    expect(order.at(-1)).toBe(code);
    await act(async () => {
      gates.get(code)?.(Response.json(inventoryPage([row])));
      await Promise.resolve();
    });
  }
  await waitFor(() => {
    expect(within(list()).getAllByRole("listitem")).toHaveLength(3);
  });
  expect(order).toEqual(["OT-337", "OT-338", "L-500"]);
});

test("an unknown or foreign code answers a neutral not recognized and adds nothing", async () => {
  const { input } = await openScan();
  await userEvent.type(input, "ZZ-999{Enter}");
  await screen.findByText(es["transfers.new.scanUnknown"].replace("{code}", "ZZ-999"));
  expect(screen.queryByRole("list", { name: es["transfers.new.section.items"] })).toBeNull();
  expect(document.activeElement).toBe(input);
});

test("an ambiguous lot code asks for an explicit choice and adds only the chosen piece", async () => {
  const { input } = await openScan();
  await userEvent.type(input, "L-337{Enter}");
  const group = await screen.findByRole("group", {
    name: es["transfers.new.scanChoose"].replace("{code}", "L-337"),
  });
  expect(screen.queryByRole("list", { name: es["transfers.new.section.items"] })).toBeNull();
  await userEvent.click(within(group).getByRole("button", { name: /OT-338/ }));
  await within(list()).findByText(/OT-338/);
  expect(within(list()).queryByText(/OT-337/)).toBeNull();
  expect(screen.queryByRole("group", { name: /L-337/ })).toBeNull();
});

test("a code without availability is listed with its translated reason and blocks the shipment", async () => {
  const { input } = await openScan();
  await userEvent.type(input, "L-600{Enter}");
  await within(list()).findByText(es["inventory.blocker.transferInsufficientStock"]);
  expect(within(list()).getByText(es["transfers.new.lineBlocked"])).toBeTruthy();
  await screen.findByText(/no puede ir/);
  expect(
    screen.getByRole("button", { name: es["transfers.new.submit"] }).getAttribute("aria-disabled"),
  ).toBe("true");
});

test("a duplicate scan does not add a second line and says so", async () => {
  const { input } = await openScan();
  await userEvent.type(input, "OT-337{Enter}");
  await within(list()).findByText(/OT-337/);
  await userEvent.type(input, "OT-337{Enter}");
  await screen.findByText(/ya está en la lista/);
  expect(within(list()).getAllByRole("listitem")).toHaveLength(1);
});

test("a failed lookup is reported and the next code still resolves", async () => {
  let calls = 0;
  const { input } = await openScan({
    [`GET ${stockPath}`]: (request) => {
      if ((searchOf(request.path) ?? "") === "") return Response.json(inventoryPage(catalog));
      calls += 1;
      return calls === 1 ? apiError(503, "service_unavailable") : stockAnswer(request.path);
    },
  });
  await userEvent.type(input, "OT-337{Enter}OT-338{Enter}");
  await within(list()).findByText(/OT-338/);
  expect(within(list()).queryByText(/OT-337/)).toBeNull();
});

test("the list picker stays available as a fallback and fills the same list", async () => {
  await openScan();
  const trigger = await screen.findByRole("combobox", { name: es["transfers.new.pickLabel"] });
  await userEvent.click(trigger);
  const popup = document.getElementById(trigger.getAttribute("aria-controls") ?? "");
  if (!popup) throw new Error("The picker must own its popup");
  await userEvent.click(await within(popup).findByRole("option", { name: /OT-338/ }));
  await within(list()).findByText(/OT-338/);
});

test("an operator with one authorized origin sees it fixed and read-only", async () => {
  const [origin, destination] = preparationLocations;
  if (!origin || !destination) throw new Error("Expected two fixture places");
  await openInventory({
    path: "/inventory/transfers/new",
    me: me(),
    routes: {
      [`GET ${locationsPath}`]: (request) => {
        const query = new URL(request.path, "https://test.invalid").searchParams;
        return Response.json(
          query.get("page_size") === "2" ? inventoryPage([origin]) : inventoryPage([destination]),
        );
      },
      [`GET ${stockPath}`]: (request) => stockAnswer(request.path),
    },
  });
  const field = await screen.findByRole<HTMLInputElement>("textbox", {
    name: es["transfers.new.origin"],
  });
  expect(field.readOnly).toBe(true);
  expect(field.value).toBe("Origin warehouse · WH-337");
  expect(screen.queryByRole("combobox", { name: es["transfers.new.origin"] })).toBeNull();
});

test("a lot label printed by id in W19 is read in W12 as the lot code (flows-map finding)", async () => {
  const id = bulk.lot_id;
  const { api, input } = await openScan({
    [`GET /api/v1/lots/${id}/`]: () => Response.json({ id, code: "L-500" }),
  });
  await userEvent.type(input, `wbf:1:lot:${id}{Enter}`);
  await within(list()).findByText(/L-500/);
  expect(stockReads(api, "L-500")).toHaveLength(1);
  expect(stockReads(api, `wbf:1:lot:${id}`)).toHaveLength(0);
});
