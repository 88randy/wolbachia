import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { messages } from "@wolbachia/i18n";
import type { Schemas } from "@wolbachia/api-client";
import { openInventory } from "../../test/inventory-api";
import { inventoryPage } from "../../test/inventory-fixtures";
import type { FakeApiRoutes } from "../../test/fake-api";
import {
  transfer,
  transferEvent,
  transferLotRoute,
  transferMe,
  TRANSFER_ID,
  TRANSFER_LINE_ID,
  TRANSFER_SIGNATURE_ID,
} from "./transfer-fixtures";
import "../../test/slow-app-flows";

vi.mock("./TransferSignature", () => ({
  TransferSignature: ({
    onVerified,
    isBlocked,
  }: {
    onVerified: (id: string) => void;
    isBlocked?: boolean;
  }) => (
    <button
      type="button"
      disabled={isBlocked}
      onClick={() => {
        onVerified(TRANSFER_SIGNATURE_ID);
      }}
    >
      Firmar
    </button>
  ),
}));
const es = messages["es-MX"];
const resolvePath = `/api/v1/transfers/${TRANSFER_ID}/resolve-code/`;
const receivePath = `/api/v1/transfers/${TRANSFER_ID}/receive/`;
const match: Schemas["TransferCodeMatch"] = {
  line_id: TRANSFER_LINE_ID,
  lot_code: "L-001",
  piece_code: null,
  piece_ordinal: null,
  unit: "piece",
  supply_label: "Synthetic supply",
  quantity: "1",
};
function meWith(...extra: string[]) {
  const me = transferMe();
  return { ...me, permissions: [...me.permissions, ...extra] };
}
function routes(isBiological: boolean, record = transfer()): FakeApiRoutes {
  return {
    "GET /api/v1/transfers/": () => Response.json(inventoryPage([record])),
    [`GET /api/v1/transfers/${TRANSFER_ID}/`]: () => Response.json(record),
    ...transferLotRoute(isBiological),
    // Fresh Response per request: a shared one cannot be read twice.
    [`GET ${resolvePath}`]: (request) => {
      const code = new URL(request.path, "https://test.invalid").searchParams.get("code");
      return Response.json(
        code === "L-001"
          ? { status: "expected", revision: 2, matches: [match] }
          : { status: "unknown", revision: 2, matches: [] },
      );
    },
    [`POST ${receivePath}`]: () => Response.json(transferEvent({ kind: "receive", revision: 3 })),
  };
}
async function scan(code: string) {
  const input = await screen.findByRole<HTMLInputElement>("textbox", {
    name: es["transfers.scan.label"],
  });
  await userEvent.type(input, `${code}{Enter}`);
}
async function fillReceived(quantity: string) {
  const field = await screen.findByRole<HTMLInputElement>("textbox", {
    name: es["transfers.receive.received"],
  });
  await userEvent.clear(field);
  await userEvent.type(field, quantity);
}
function receives(api: { requests: { method: string; path: string; body: unknown }[] }) {
  return api.requests.filter(
    (request) => request.method === "POST" && request.path === receivePath,
  );
}
function fillReading(
  index: number,
  values: { time: string; temperature: string; humidity: string },
) {
  fireEvent.change(screen.getAllByLabelText(es["conditions.field.time"])[index] as HTMLElement, {
    target: { value: values.time },
  });
  fireEvent.change(
    screen.getAllByLabelText(es["conditions.field.temperature"])[index] as HTMLElement,
    { target: { value: values.temperature } },
  );
  fireEvent.change(
    screen.getAllByLabelText(es["conditions.field.humidity"])[index] as HTMLElement,
    { target: { value: values.humidity } },
  );
}
const receiveButton = () => screen.getByRole("button", { name: es["transfers.action.receive"] });

test("W13 asks for both daily readings of a biological lot and sends them inside the receive payload", async () => {
  const user = userEvent.setup();
  const { api } = await openInventory({
    path: "/inventory/transfers/T-152",
    me: meWith("condition.create"),
    routes: routes(true),
  });
  await fillReceived("1");
  await user.click(await screen.findByRole("button", { name: "Firmar" }));
  await screen.findAllByLabelText(es["conditions.field.time"]);
  expect(await screen.findByText(es["transfers.receive.needsReadings"])).toBeTruthy();
  await user.click(receiveButton());
  expect(receives(api)).toHaveLength(0);
  fillReading(0, { time: "08:15", temperature: "23", humidity: "65" });
  fillReading(1, { time: "16:30", temperature: "24.5", humidity: "70" });
  await user.click(receiveButton());
  await vi.waitFor(() => {
    expect(receives(api)).toHaveLength(1);
  });
  const body = receives(api)[0]?.body as Schemas["ReceiveTransferRequest"];
  expect(body.condition_readings).toHaveLength(2);
  expect(body.condition_readings).toMatchObject([
    { temperature_c: "23", humidity_pct: "65" },
    { temperature_c: "24.5", humidity_pct: "70" },
  ]);
  // The readings travel with the receipt: no standalone capture before the lot arrived.
  expect(api.requests.some((request) => request.path.includes("/conditions/"))).toBe(false);
});

test("W13 shows the readings disabled with the reason when the person cannot record conditions", async () => {
  const { api } = await openInventory({
    path: "/inventory/transfers/T-152",
    me: transferMe(),
    routes: routes(true),
  });
  await fillReceived("1");
  expect(await screen.findByText(es["transfers.conditions.blocked"])).toBeTruthy();
  const times = await screen.findAllByLabelText<HTMLInputElement>(es["conditions.field.time"]);
  expect(times.every((field) => field.disabled)).toBe(true);
  await userEvent.click(await screen.findByRole("button", { name: "Firmar" }));
  await userEvent.click(receiveButton());
  await vi.waitFor(() => {
    expect(receives(api)).toHaveLength(1);
  });
  expect(receives(api)[0]?.body).not.toHaveProperty("condition_readings");
});

test("W13 corrects an unknown label by scanning the right one and links them", async () => {
  const user = userEvent.setup();
  const { api } = await openInventory({
    path: "/inventory/transfers/T-152",
    me: transferMe(),
    routes: routes(false),
  });
  await fillReceived("0");
  await scan("wrong-label");
  await screen.findByText(es["transfers.scan.extra"]);
  await user.click(await screen.findByRole("button", { name: es["transfers.unknown.correct"] }));
  await screen.findByText(es["transfers.unknown.correcting"]);
  await scan("L-001");
  await screen.findByText(/^Corregida con/);
  await user.click(await screen.findByRole("button", { name: "Firmar" }));
  // A corrected label needs no note.
  await user.click(receiveButton());
  await vi.waitFor(() => {
    expect(receives(api)).toHaveLength(1);
  });
  const body = receives(api)[0]?.body as Schemas["ReceiveTransferRequest"];
  expect(body.scanned).toMatchObject([
    {
      kind: "unidentified_extra",
      unidentified_code: "wrong-label",
      replaced_by_line_id: TRANSFER_LINE_ID,
    },
    { kind: "expected", line_id: TRANSFER_LINE_ID },
  ]);
});

test("W13 keeps an unknown label as an observation that needs its note", async () => {
  const user = userEvent.setup();
  const { api } = await openInventory({
    path: "/inventory/transfers/T-152",
    me: transferMe(),
    routes: routes(false),
  });
  await fillReceived("1");
  await scan("wrong-label");
  await user.click(await screen.findByRole("button", { name: "Firmar" }));
  expect(await screen.findByText(es["transfers.receive.needsNotes"])).toBeTruthy();
  await user.click(receiveButton());
  expect(receives(api)).toHaveLength(0);
  await user.type(screen.getByLabelText(es["transfers.unknown.note"]), "Sticker on the box");
  await user.click(receiveButton());
  await vi.waitFor(() => {
    expect(receives(api)).toHaveLength(1);
  });
  const body = receives(api)[0]?.body as Schemas["ReceiveTransferRequest"];
  const unknown = body.scanned.find((scan) => scan.kind === "unidentified_extra");
  expect(unknown).toMatchObject({ note: "Sticker on the box" });
  expect(unknown).not.toHaveProperty("replaced_by_line_id");
});

test("a received transfer lists its observations and arrival readings, with no difference link", async () => {
  const receipt = transferEvent({
    kind: "receive",
    revision: 3,
    created_by_name: "Ana Receiver",
    manifest: {
      evidence: [],
      observations: [
        {
          scan_id: "15200000-0000-4000-8000-000000000020",
          kind: "unidentified_extra",
          unidentified_code: "wrong-label",
          quantity: "1",
          note: "Sticker on the box",
          evidence_ids: [TRANSFER_SIGNATURE_ID],
          replaced_by_line_id: TRANSFER_LINE_ID,
        },
      ],
      condition_readings: [
        {
          lot_id: transfer().lines[0]?.lot_id ?? "",
          device_time: "2026-11-06T14:00:00Z",
          temperature_c: "23",
          humidity_pct: "65",
        },
      ],
    },
  });
  await openInventory({
    path: "/inventory/transfers/T-152",
    me: transferMe(),
    routes: routes(
      false,
      transfer({ state: "received", revision: 3, events: [transferEvent(), receipt] }),
    ),
  });
  expect(await screen.findByText(/Ana Receiver: wrong-label/)).toBeTruthy();
  expect(screen.getByText("Sticker on the box")).toBeTruthy();
  expect(screen.getByText(/^Corregida con/)).toBeTruthy();
  expect(screen.getByText("23 °C · 65 %")).toBeTruthy();
  expect(screen.queryByText(es["transfers.record.seeDifference"])).toBeNull();
});
