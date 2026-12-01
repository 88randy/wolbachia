import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { messages } from "@wolbachia/i18n";
import type { Schemas } from "@wolbachia/api-client";
import { inventoryMe, openInventory } from "../../../test/inventory-api";
import { inventoryPage, INVENTORY_CENTER } from "../../../test/inventory-fixtures";
import { apiError } from "../../../test/fake-api";
import {
  preparationLocations,
  preparationStock,
  PREPARATION_ORIGIN,
  PREPARATION_DESTINATION,
} from "./preparation-fixtures";
import "../../../test/slow-app-flows";

const es = messages["es-MX"];
const locationsPath = "/api/v1/transfers/preparation-locations/";
const stockPath = "/api/v1/transfers/preparation-stock/";
const me = () => inventoryMe({ permissions: ["transfer.create"] });
async function openPicker(name: string) {
  const trigger = await screen.findByRole("combobox", { name });
  await userEvent.click(trigger);
  const popup = document.getElementById(trigger.getAttribute("aria-controls") ?? "");
  if (!popup) throw new Error("The preparation picker must own its open popup");
  return within(popup);
}
async function select(name: string, option: string | RegExp) {
  const popup = await openPicker(name);
  await userEvent.click(await popup.findByRole("option", { name: option }));
}
async function selectRoute() {
  await select(es["transfers.new.origin"], "Origin warehouse · WH-337");
  await select(es["transfers.new.destination"], "Destination warehouse · DST-337");
}
test("W12 prepares exact real pieces with transfer.create alone and server-bounded route and stock choices", async () => {
  let posted: Schemas["PrepareTransferRequest"] | undefined;
  const { api } = await openInventory({
    path: "/inventory/transfers/new",
    me: me(),
    routes: {
      [`GET ${locationsPath}`]: () => Response.json(inventoryPage(preparationLocations)),
      [`GET ${stockPath}`]: () => Response.json(inventoryPage([preparationStock])),
      "POST /api/v1/transfers/": (request) => {
        posted = request.body as Schemas["PrepareTransferRequest"];
        return apiError(409, "transfer_state_conflict");
      },
    },
  });
  await selectRoute();
  await select(es["inventory.lineItems.lotOf"].replace("{number}", "1"), /OT-337/);
  await userEvent.click(screen.getByRole("button", { name: es["transfers.new.submit"] }));
  await waitFor(() => {
    expect(posted).toBeDefined();
  });
  expect(posted).toMatchObject({
    origin_id: PREPARATION_ORIGIN,
    destination_id: PREPARATION_DESTINATION,
    lines: [
      {
        lot_id: preparationStock.lot_id,
        piece_id: preparationStock.piece_id,
        unit_version_id: preparationStock.unit_version_id,
        quantity: "1",
      },
    ],
  });
  const reads = api.requests.filter((request) => request.path.startsWith(stockPath));
  expect(reads.length).toBeGreaterThanOrEqual(1);
  expect(new URL(reads[0]?.path ?? "", "https://test.invalid").searchParams.get("page_size")).toBe(
    "25",
  );
  expect(api.requests.some((request) => /\/api\/v1\/(locations|lots)\//.test(request.path))).toBe(
    false,
  );
  expect(screen.getByRole("main").textContent).not.toMatch(
    /[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}/i,
  );
});
test("W12 searches and pages preparation places on the server and explains an empty route", async () => {
  const { api } = await openInventory({
    path: "/inventory/transfers/new",
    me: me(),
    routes: {
      [`GET ${locationsPath}`]: (request) => {
        const query = new URL(request.path, "https://test.invalid").searchParams;
        return Response.json({
          ...inventoryPage(query.get("search") ? [] : preparationLocations),
          next: query.get("page") === "2" ? null : "?page=2",
        });
      },
    },
  });
  const nextButtons = await screen.findAllByRole("button", { name: es["table.pager.next"] });
  const next = nextButtons[0];
  if (!next) throw new Error("Expected the origin choices pager");
  await waitFor(() => {
    expect(next.hasAttribute("disabled")).toBe(false);
  });
  await userEvent.click(next);
  await waitFor(() => {
    expect(api.requests.some((request) => request.path.includes("page=2"))).toBe(true);
  });
  const popup = await openPicker(es["transfers.new.origin"]);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    const input = popup.getByPlaceholderText(es["table.filters.searchPlaceholder"]);
    fireEvent.change(input, { target: { value: "m" } });
    fireEvent.change(input, { target: { value: "missing" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(299);
    });
    expect(api.requests.filter((request) => request.path.includes("search=m"))).toHaveLength(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    await vi.waitFor(() => {
      expect(popup.queryByText(es["transfers.new.noLocations"])).not.toBeNull();
    });
  } finally {
    vi.useRealTimers();
  }
  await screen.findByText(es["transfers.new.noLocations"]);
  const searches = api.requests.filter((request) => request.path.includes("search=m"));
  expect(searches).toHaveLength(1);
  expect(searches[0]?.path).toContain("search=missing");
  expect(searches[0]?.path).toContain("page=1");
});
test("a late W12 choice response cannot repopulate a newly empty scope", async () => {
  let release: ((response: Response) => void) | undefined;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const { api, app } = await openInventory({
    path: "/inventory/transfers/new",
    me: me(),
    routes: {
      [`GET ${locationsPath}`]: () => pending,
    },
  });
  await waitFor(() => {
    expect(api.requests.some((request) => request.path.startsWith(locationsPath))).toBe(true);
  });
  api.setRoute("GET /api/v1/me/", () =>
    Response.json(
      inventoryMe({
        permissions: [],
        scope: {
          centers: { mode: "selected", ids: [INVENTORY_CENTER] },
          quadrants: { mode: "none", ids: [] },
        },
      }),
    ),
  );
  await act(async () => {
    await app.queryClient.refetchQueries({ queryKey: ["me"] });
  });
  await act(async () => {
    release?.(Response.json(inventoryPage(preparationLocations)));
    await pending;
  });
  expect(screen.queryByRole("combobox", { name: es["transfers.new.origin"] })).toBeNull();
  expect(screen.queryByText("Origin warehouse · WH-337")).toBeNull();
});
test("changing the destination hides the old route's stock while new availability is pending", async () => {
  const template = preparationLocations[1];
  if (!template) throw new Error("Expected the destination choice");
  const destination = {
    ...template,
    id: "33700000-0000-4000-8000-000000000099",
    name: "Other destination",
  };
  let release: ((response: Response) => void) | undefined;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  await openInventory({
    path: "/inventory/transfers/new",
    me: me(),
    routes: {
      [`GET ${locationsPath}`]: () =>
        Response.json(inventoryPage([...preparationLocations, destination])),
      [`GET ${stockPath}`]: (request) => {
        const target = new URL(request.path, "https://test.invalid").searchParams.get(
          "destination",
        );
        return target === destination.id
          ? pending
          : Response.json(inventoryPage([preparationStock]));
      },
    },
  });
  await selectRoute();
  await select(es["inventory.lineItems.lotOf"].replace("{number}", "1"), /OT-337/);
  await select(es["transfers.new.destination"], "Other destination · DST-337");
  await userEvent.click(
    screen.getByRole("combobox", {
      name: es["inventory.lineItems.lotOf"].replace("{number}", "1"),
    }),
  );
  expect(screen.queryByRole("option", { name: /OT-337/ })).toBeNull();
  expect(
    screen.getByRole("button", { name: es["transfers.new.submit"] }).getAttribute("aria-disabled"),
  ).toBe("true");
  await act(async () => {
    release?.(Response.json(inventoryPage([])));
    await pending;
  });
});
test("a lost preparation retains its exact folio and body across a center fence and waits for fresh action authority before explicit retry", async () => {
  const commands: unknown[] = [];
  let shouldHold = false;
  let hasStarted = false;
  let release: ((response: Response) => void) | undefined;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const { app } = await openInventory({
    path: "/inventory/transfers/new",
    me: me(),
    routes: {
      [`GET ${locationsPath}`]: () => Response.json(inventoryPage(preparationLocations)),
      [`GET ${stockPath}`]: () => {
        if (shouldHold) {
          hasStarted = true;
          return pending;
        }
        return Response.json(inventoryPage([preparationStock]));
      },
      "POST /api/v1/transfers/": (request) => {
        commands.push(request.body);
        throw new TypeError("Synthetic lost preparation response");
      },
    },
  });
  await selectRoute();
  await select(es["inventory.lineItems.lotOf"].replace("{number}", "1"), /OT-337/);
  await userEvent.click(screen.getByRole("button", { name: es["transfers.new.submit"] }));
  await screen.findByText(es["transfers.new.frozen"]);
  shouldHold = true;
  await act(async () => {
    await app.router.navigate({
      to: "/inventory/transfers/new",
      search: { center: INVENTORY_CENTER },
    });
  });
  await waitFor(() => {
    expect(hasStarted).toBe(true);
  });
  expect(screen.queryByText(es["transfers.new.frozen"])).toBeNull();
  expect(commands).toHaveLength(1);
  await act(async () => {
    release?.(Response.json(inventoryPage([preparationStock])));
    await pending;
  });
  await userEvent.click(await screen.findByRole("button", { name: es["common.actions.retry"] }));
  await waitFor(() => {
    expect(commands).toHaveLength(2);
  });
  expect(commands[1]).toEqual(commands[0]);
});
test.each([403, 404])(
  "an unsubmitted draft stays hidden across a context change and is retired when its first-page paired action read returns %s",
  async (status) => {
    let shouldHold = false;
    let hasStarted = false;
    let release: ((response: Response) => void) | undefined;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const { app } = await openInventory({
      path: "/inventory/transfers/new",
      me: me(),
      routes: {
        [`GET ${locationsPath}`]: () => Response.json(inventoryPage(preparationLocations)),
        [`GET ${stockPath}`]: () => {
          if (shouldHold) {
            hasStarted = true;
            return pending;
          }
          return Response.json(inventoryPage([preparationStock]));
        },
      },
    });
    await selectRoute();
    await select(es["inventory.lineItems.lotOf"].replace("{number}", "1"), /OT-337/);
    shouldHold = true;
    await act(async () => {
      await app.router.navigate({
        to: "/inventory/transfers/new",
        search: { center: INVENTORY_CENTER },
      });
    });
    await waitFor(() => {
      expect(hasStarted).toBe(true);
    });
    expect(screen.getByRole("main").textContent).not.toContain("OT-337");
    await act(async () => {
      release?.(apiError(status, status === 403 ? "permission_denied" : "not_found"));
      await pending;
    });
    await screen.findByRole("combobox", { name: es["transfers.new.origin"] });
    expect(screen.getByRole("main").textContent).not.toContain("OT-337");
    expect(screen.queryByRole("button", { name: es["common.actions.retry"] })).toBeNull();
  },
);
