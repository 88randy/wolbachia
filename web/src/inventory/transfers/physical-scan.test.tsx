import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { messages } from "@wolbachia/i18n";
import type { Schemas } from "@wolbachia/api-client";
import { openInventory, inventoryMe } from "../../test/inventory-api";
import { apiError } from "../../test/fake-api";
import { inventoryPage } from "../../test/inventory-fixtures";
import type { FakeApiRoutes } from "../../test/fake-api";
import {
  transfer,
  transferLine,
  transferMe,
  TRANSFER_ID,
  TRANSFER_LINE_ID,
} from "./transfer-fixtures";
import "../../test/slow-app-flows";

const es = messages["es-MX"];
const resolvePath = `/api/v1/transfers/${TRANSFER_ID}/resolve-code/`;
function routes(record = transfer()): FakeApiRoutes {
  return {
    "GET /api/v1/transfers/": () => Response.json(inventoryPage([record])),
    [`GET /api/v1/transfers/${TRANSFER_ID}/`]: () => Response.json(record),
  };
}
const match: Schemas["TransferCodeMatch"] = {
  line_id: TRANSFER_LINE_ID,
  lot_code: "L-001",
  piece_code: "OT-001",
  piece_ordinal: 1,
  unit: "piece",
  supply_label: "Synthetic supply",
  quantity: "1",
};
async function scan(code: string) {
  const input = await screen.findByRole<HTMLInputElement>("textbox", {
    name: es["transfers.scan.label"],
  });
  await userEvent.clear(input);
  await userEvent.type(input, `${code}{Enter}`);
  return input;
}
async function emptyReceived() {
  const field = await screen.findByRole<HTMLInputElement>("textbox", {
    name: es["transfers.receive.received"],
  });
  await userEvent.clear(field);
  await userEvent.type(field, "0");
  return field;
}
test("W13 resolves a physical label within its manifest, keeps exact quantities and returns scanner focus", async () => {
  const { api } = await openInventory({
    path: "/inventory/transfers/T-152",
    me: transferMe(),
    routes: {
      ...routes(),
      [`GET ${resolvePath}`]: () =>
        Response.json({ status: "expected", revision: 2, matches: [match] }),
    },
  });
  const quantity = await screen.findByRole<HTMLInputElement>("textbox", {
    name: es["transfers.receive.received"],
  });
  expect(quantity.value).toBe("0");
  const input = await scan("wbf:1:paddle:OT-001");
  await screen.findByText(es["transfers.scan.accepted"]);
  expect(quantity.value).toBe("1");
  expect(document.activeElement).toBe(input);
  const request = api.requests.find((request) => request.path.startsWith(resolvePath));
  expect(
    new URL(request?.path ?? "", "https://test.invalid").searchParams.get("expected_revision"),
  ).toBe("2");
  expect(api.requests.some((request) => /\/api\/v1\/(locations|lots)\//.test(request.path))).toBe(
    false,
  );
});

test("W13 captures and clears a scan before disabling input until its resolution finishes", async () => {
  let release: ((response: Response) => void) | undefined;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const { api } = await openInventory({
    path: "/inventory/transfers/T-152",
    me: transferMe(),
    routes: { ...routes(), [`GET ${resolvePath}`]: () => pending },
  });
  const quantity = await emptyReceived();
  const input = screen.getByRole<HTMLInputElement>("textbox", { name: es["transfers.scan.label"] });
  const scanQuantity = screen.getByRole<HTMLInputElement>("textbox", {
    name: es["transfers.scan.quantity"],
  });
  await userEvent.type(input, "L-001");
  act(() => {
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.change(input, { target: { value: "OT-002" } });
    fireEvent.change(scanQuantity, { target: { value: "3" } });
  });
  expect(input.value).toBe("");
  expect(scanQuantity.value).toBe("1");
  expect(input.disabled).toBe(true);
  await waitFor(() => {
    expect(api.requests.filter((request) => request.path.startsWith(resolvePath))).toHaveLength(1);
  });
  await userEvent.type(input, "OT-002{Enter}");
  expect(input.value).toBe("");
  expect(api.requests.filter((request) => request.path.startsWith(resolvePath))).toHaveLength(1);
  await act(async () => {
    release?.(Response.json({ status: "expected", revision: 2, matches: [match] }));
    await pending;
  });
  await screen.findByText(es["transfers.scan.accepted"]);
  expect(input.disabled).toBe(false);
  expect(document.activeElement).toBe(input);
  expect(quantity.value).toBe("1");
  api.setRoute(`GET ${resolvePath}`, () =>
    Response.json({ status: "unknown", revision: 2, matches: [] }),
  );
  await scan("OT-002");
  await screen.findByText(es["transfers.scan.extra"]);
  const codes = api.requests
    .filter((request) => request.path.startsWith(resolvePath))
    .map((request) => new URL(request.path, "https://test.invalid").searchParams.get("code"));
  expect(codes).toEqual(["L-001", "OT-002"]);
});
test("W13 requires an explicit human piece choice for ambiguous lot codes", async () => {
  const second = transferLine({
    id: "33700000-0000-4000-8000-000000000009",
    piece_id: "33700000-0000-4000-8000-000000000010",
    piece_code: "OT-002",
    piece_ordinal: 2,
  });
  await openInventory({
    path: "/inventory/transfers/T-152",
    me: transferMe(),
    routes: {
      ...routes(
        transfer({
          lines: [
            transferLine({
              piece_id: "33700000-0000-4000-8000-000000000011",
              piece_code: "OT-001",
              piece_ordinal: 1,
            }),
            second,
          ],
        }),
      ),
      [`GET ${resolvePath}`]: () =>
        Response.json({
          status: "ambiguous",
          revision: 2,
          matches: [
            match,
            { ...match, line_id: second.id, piece_code: "OT-002", piece_ordinal: 2 },
          ],
        }),
    },
  });
  const fields = await screen.findAllByRole<HTMLInputElement>("textbox", {
    name: es["transfers.receive.received"],
  });
  for (const field of fields) {
    await userEvent.clear(field);
    await userEvent.type(field, "0");
  }
  await scan("L-001");
  await screen.findByRole("button", { name: /OT-002/ });
  const scannedQuantity = screen.getByRole("textbox", { name: es["transfers.scan.quantity"] });
  await userEvent.clear(scannedQuantity);
  await userEvent.type(scannedQuantity, "3");
  expect(screen.queryByRole("button", { name: /OT-002/ })).toBeNull();
  expect(fields[1]?.value).toBe("0");
  await userEvent.clear(scannedQuantity);
  await userEvent.type(scannedQuantity, "1");
  await scan("L-001");
  const choice = await screen.findByRole("button", { name: /OT-002/ });
  expect(fields[1]?.value).toBe("0");
  await userEvent.click(choice);
  expect(fields[0]?.value).toBe("0");
  expect(fields[1]?.value).toBe("1");
});
test.each(["foreign-physical-label", TRANSFER_LINE_ID])(
  "unknown label %s cannot credit an expected line or trigger a foreign lookup",
  async (code) => {
    const { api } = await openInventory({
      path: "/inventory/transfers/T-152",
      me: transferMe(),
      routes: {
        ...routes(),
        [`GET ${resolvePath}`]: () =>
          Response.json({ status: "unknown", revision: 2, matches: [] }),
      },
    });
    const quantity = await emptyReceived();
    await scan(code);
    await screen.findByText(es["transfers.scan.extra"]);
    expect(quantity.value).toBe("0");
    expect(api.requests.filter((request) => request.path.startsWith(resolvePath))).toHaveLength(1);
  },
);
test("a stale revision resolver failure retains reception input for explicit correction", async () => {
  const { api } = await openInventory({
    path: "/inventory/transfers/T-152",
    me: transferMe(),
    routes: {
      ...routes(),
      [`GET ${resolvePath}`]: () => apiError(409, "transfer_revision_conflict"),
    },
  });
  const quantity = await emptyReceived();
  const input = await scan("L-001");
  await waitFor(() => {
    expect(api.requests.filter((request) => request.path.startsWith(resolvePath))).toHaveLength(1);
  });
  expect(input.value).toBe("");
  expect(quantity.value).toBe("0");
  expect(api.requests.some((request) => request.method === "POST")).toBe(false);
});
test("a pending scan cannot publish after the current permission scope changes", async () => {
  let release: ((response: Response) => void) | undefined;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const { api, app } = await openInventory({
    path: "/inventory/transfers/T-152",
    me: transferMe(),
    routes: {
      ...routes(),
      [`GET ${resolvePath}`]: () => pending,
    },
  });
  await emptyReceived();
  await scan("L-001");
  await waitFor(() => {
    expect(api.requests.some((request) => request.path.startsWith(resolvePath))).toBe(true);
  });
  api.setRoute("GET /api/v1/me/", () =>
    Response.json(
      inventoryMe({
        permissions: [],
        scope: { centers: { mode: "none", ids: [] }, quadrants: { mode: "none", ids: [] } },
      }),
    ),
  );
  await act(async () => {
    await app.queryClient.refetchQueries({ queryKey: ["me"] });
  });
  await act(async () => {
    release?.(Response.json({ status: "expected", revision: 2, matches: [match] }));
    await pending;
  });
  expect(screen.queryByRole("textbox", { name: es["transfers.scan.label"] })).toBeNull();
  expect(screen.queryByText(es["transfers.scan.accepted"])).toBeNull();
});
test("an unmaterialized voided source shows its retained reason and author alongside the real prepared phase", async () => {
  const record = transfer({
    state: "prepared",
    lifecycle: "active",
    source_lifecycles: [
      {
        source_event_id: "33700000-0000-4000-8000-000000000070",
        status: "in_review",
        code: "clock_skew",
        params: {},
        is_effective: false,
        is_voided: true,
        voided_at: "2026-11-30T12:00:00Z",
        void_reason_code: "duplicate",
        void_reason_label_es: "Capturado dos veces",
        void_reason_label_en: "Duplicate entry",
        void_reason: "Synthetic reviewed duplicate",
        voided_by_id: null,
        voided_by_label: "synthetic-reviewer",
      },
    ],
  });
  await openInventory({
    path: "/inventory/transfers/T-152",
    me: transferMe(),
    routes: routes(record),
  });
  await screen.findByText(es["transfers.lifecycle.voided"]);
  expect(screen.getByText("Capturado dos veces").isConnected).toBe(true);
  expect(screen.getByText("Synthetic reviewed duplicate").isConnected).toBe(true);
  expect(screen.getByText(/synthetic-reviewer/).isConnected).toBe(true);
  expect(screen.getByText(es["transfers.state.prepared"]).isConnected).toBe(true);
  expect(screen.queryByRole("button", { name: /anular|void/i })).toBeNull();
});
