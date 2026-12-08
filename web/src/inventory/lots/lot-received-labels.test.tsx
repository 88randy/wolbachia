import { QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiClientProvider } from "../../api/ApiClientProvider";
import { createWebApiClient } from "../../api/create-web-api-client";
import { createAppQueryClient } from "../../api/query-client";
import { setupI18n } from "../../i18n/setup-i18n";
import { parseFlatSearch, stringifyFlatSearch } from "../../router/flat-search";
import { setExpectedAttestation } from "../../session/attestation";
import { createFakeApi, FAKE_IDENTITY } from "../../test/fake-api";
import { inventoryLot } from "../../test/inventory-fixtures";
import "../../test/slow-app-flows";
import { LotReceivedLabels, defaultLabelCount } from "./LotReceivedLabels";

const LOT = inventoryLot({
  id: "70000000-0000-4000-8000-0000000000c1",
  code: "L-0001",
  quantity: "3.000000",
  label_state: "unlabeled",
});

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:label");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

async function renderStep() {
  const api = createFakeApi({
    [`GET /api/v1/lots/${LOT.id}/labels/`]: () =>
      new Response("%PDF-1.4", { headers: { "content-type": "application/pdf" } }),
    "POST /api/v1/labels/applications/": () =>
      Response.json({ id: "a1", code: LOT.code }, { status: 201 }),
  });
  const client = createWebApiClient({ apiBaseUrl: "/api/v1" }, { fetch: api.fetch });
  setExpectedAttestation(FAKE_IDENTITY);
  const root = createRootRoute();
  const route = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: () => <LotReceivedLabels lot={LOT} onAnother={vi.fn()} />,
  });
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
    parseSearch: parseFlatSearch,
    stringifySearch: stringifyFlatSearch,
  });
  await router.load();
  const i18n = await setupI18n("es-MX");
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={createAppQueryClient({ retry: false })}>
        <ApiClientProvider client={client}>
          <RouterProvider router={router} />
        </ApiClientProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return api;
}

test("the default count is the whole-number quantity, clamped, else one", () => {
  expect(defaultLabelCount("3.000000")).toBe(3);
  expect(defaultLabelCount("0")).toBe(1);
  expect(defaultLabelCount(null)).toBe(1);
});

test("after receiving, 'Imprimir etiquetas (N)' prints N copies and only then asks to scan one stuck on", async () => {
  const user = userEvent.setup();
  const api = await renderStep();
  expect(screen.queryByRole("textbox", { name: "Escanea la etiqueta del lote" })).toBeNull();
  await user.click(await screen.findByRole("button", { name: "Imprimir etiquetas (3)" }));
  const input = await screen.findByRole("textbox", { name: "Escanea la etiqueta del lote" });
  const print = api.requests.find((request) => request.path.includes("/labels/?"));
  expect(new URL(print?.path ?? "", "https://test.invalid").searchParams.get("quantity")).toBe("3");
  await user.type(input, `wbf:1:lot:${LOT.id}{Enter}`);
  expect(await screen.findByText("Etiqueta de L-0001 confirmada.")).toBeDefined();
});
