import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { messages } from "@wolbachia/i18n";
import { inventoryMe, openInventory } from "../../../test/inventory-api";
import { inventoryPage } from "../../../test/inventory-fixtures";
import { apiError } from "../../../test/fake-api";
import { preparationLocations, preparationStock, PREPARATION_ORIGIN } from "./preparation-fixtures";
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
async function select(name: string, option: string) {
  const popup = await openPicker(name);
  await userEvent.click(await popup.findByRole("option", { name: option }));
}
async function selectRoute() {
  await select(es["transfers.new.origin"], "Origin warehouse · WH-337");
  await select(es["transfers.new.destination"], "Destination warehouse · DST-337");
}
function stockSection() {
  return within(screen.getByRole("group", { name: es["transfers.new.section.items"] }));
}
async function nextStockPage() {
  // The pager shows once the stock read says there is a next page.
  const next = await waitFor(() => {
    const button = stockSection().getByRole("button", { name: es["table.pager.next"] });
    expect(button.hasAttribute("disabled")).toBe(false);
    return button;
  });
  await userEvent.click(next);
}

test("changing the origin from stock page two requests page one for the new route", async () => {
  const otherOrigin = {
    ...preparationLocations[0],
    id: "33700000-0000-4000-8000-000000000099",
    name: "Other origin",
  };
  const { api } = await openInventory({
    path: "/inventory/transfers/new",
    me: me(),
    routes: {
      [`GET ${locationsPath}`]: () =>
        Response.json(inventoryPage([...preparationLocations, otherOrigin])),
      [`GET ${stockPath}`]: (request) => {
        const query = new URL(request.path, "https://test.invalid").searchParams;
        if (query.get("origin") !== PREPARATION_ORIGIN && query.get("page") !== "1")
          return apiError(404, "not_found");
        return Response.json({ ...inventoryPage([preparationStock]), next: "?page=2" });
      },
    },
  });
  await selectRoute();
  await nextStockPage();
  await waitFor(() => {
    expect(
      api.requests.some(
        (request) => request.path.startsWith(stockPath) && request.path.includes("page=2"),
      ),
    ).toBe(true);
  });
  await select(es["transfers.new.origin"], "Other origin · WH-337");
  await waitFor(() => {
    expect(
      api.requests.some(
        (request) => request.path.startsWith(stockPath) && request.path.includes(otherOrigin.id),
      ),
    ).toBe(true);
  });
  const reads = api.requests.filter(
    (request) => request.path.startsWith(stockPath) && request.path.includes(otherOrigin.id),
  );
  expect(
    reads.every(
      (request) => new URL(request.path, "https://test.invalid").searchParams.get("page") === "1",
    ),
  ).toBe(true);
  expect(screen.getByRole("combobox", { name: es["transfers.new.origin"] }).textContent).toContain(
    "Other origin",
  );
});

test("an out-of-range stock page preserves the selected route and offers a retry", async () => {
  await openInventory({
    path: "/inventory/transfers/new",
    me: me(),
    routes: {
      [`GET ${locationsPath}`]: () => Response.json(inventoryPage(preparationLocations)),
      [`GET ${stockPath}`]: (request) =>
        new URL(request.path, "https://test.invalid").searchParams.get("page") === "2"
          ? apiError(404, "not_found")
          : Response.json({ ...inventoryPage([preparationStock]), next: "?page=2" }),
    },
  });
  await selectRoute();
  await nextStockPage();
  await stockSection().findByRole("button", { name: es["common.actions.retry"] });
  expect(screen.getByRole("combobox", { name: es["transfers.new.origin"] }).textContent).toContain(
    "Origin warehouse",
  );
  expect(
    screen.getByRole("combobox", { name: es["transfers.new.destination"] }).textContent,
  ).toContain("Destination warehouse");
});

test("stock searches debounce into one page-one read and distinguish no matches from no stock", async () => {
  const { api } = await openInventory({
    path: "/inventory/transfers/new",
    me: me(),
    routes: {
      [`GET ${locationsPath}`]: () => Response.json(inventoryPage(preparationLocations)),
      [`GET ${stockPath}`]: () => Response.json({ ...inventoryPage([]), next: "?page=2" }),
    },
  });
  await selectRoute();
  await screen.findByText(es["transfers.new.noStock"]);
  await nextStockPage();
  const popup = await openPicker(es["inventory.lineItems.lotOf"].replace("{number}", "1"));
  const notice = es["transfers.new.noStockResults"].replace("{search}", "missing");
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
      expect(stockSection().queryAllByText(notice).length).toBeGreaterThan(0);
    });
  } finally {
    vi.useRealTimers();
  }
  await waitFor(() => {
    const reads = api.requests.filter(
      (request) => request.path.startsWith(stockPath) && request.path.includes("search=m"),
    );
    expect(reads).toHaveLength(1);
    expect(reads[0]?.path).toContain("search=missing");
    expect(reads[0]?.path).toContain("page=1");
  });
  await waitFor(() => {
    expect(stockSection().getAllByText(notice).length).toBeGreaterThan(0);
  });
  expect(stockSection().queryByText(es["transfers.new.noStock"])).toBeNull();
});
