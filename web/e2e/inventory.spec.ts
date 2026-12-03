import { test, expect } from "./fixtures/test";
import { installInventoryApi } from "./fixtures/inventory-mock";
import type { InventoryMock } from "./fixtures/inventory-mock";
import {
  LANGUAGES,
  THEMES,
  animationsSettled,
  rememberPreferences,
  expectNoAxeViolations,
  expectNoHorizontalScroll,
} from "./fixtures/a11y";
import { chooseOption } from "./fixtures/combobox";
import { interceptSyntheticTiles } from "./fixtures/map-runtime";
import { observeMapWorkers, readMapWorkers } from "./fixtures/map-worker-observation";
import { INVENTORY_LOCATION, inventoryLocation } from "../src/test/inventory-fixtures";
import type { Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const small = { width: 320, height: 700 };
// Sorting is done on the column headers: each click moves the order on by one step.
async function sortInventoryBy(
  page: Page,
  sort: { path: string; column: string; ordering: string; clicks: number },
) {
  const read = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      request.method() === "GET" &&
      url.pathname === sort.path &&
      url.searchParams.get("ordering") === sort.ordering
    );
  });
  const header = page.getByRole("button", { name: sort.column, exact: true });
  for (let click = 0; click < sort.clicks; click += 1) await header.click();
  await read;
  await expect(page).toHaveURL(new RegExp("ordering=" + sort.ordering));
}
async function expectInventoryFooter(page: Page, language: string, kind: string) {
  const dialog = page.getByRole("dialog");
  const cancel = dialog.getByRole("button", {
    name: language === "en" ? "Cancel" : "Cancelar",
    exact: true,
  });
  const submit = dialog.getByRole("button", {
    name: language === "en" ? "Create record" : "Crear registro",
    exact: true,
  });
  await expect(cancel).toBeEnabled();
  // The dialog zooms in: measure the settled footer, not a scaled frame of the animation.
  await page.waitForFunction(animationsSettled);
  const boxes = await Promise.all([cancel.boundingBox(), submit.boundingBox()]);
  if (!boxes[0] || !boxes[1]) throw new Error("Inventory footer controls must be visible");
  expect(Math.abs(boxes[0].width - boxes[1].width)).toBeLessThanOrEqual(1);
  expect(Math.abs(boxes[0].height - boxes[1].height)).toBeLessThanOrEqual(1);
  await cancel.scrollIntoViewIfNeeded();
  await attachInventoryScreenshot(page, "218-inventory-footer-" + kind + "-" + language);
  await cancel.click();
  await expect(dialog).toHaveCount(0);
}
async function attachInventoryScreenshot(page: Page, name: string, fullPage = false) {
  const path = test.info().outputPath(name + ".png");
  await page.screenshot({ path, fullPage });
  await test.info().attach(name, { path, contentType: "image/png" });
}
async function increaseText(page: Page) {
  await page.evaluate(() => {
    const root = document.documentElement;
    const computed = getComputedStyle(root);
    const sizes = Array.from(computed).filter(
      (name) => name.startsWith("--web-type-") && name.endsWith("-font-size"),
    );
    for (const name of sizes)
      root.style.setProperty(
        name,
        String(Number.parseFloat(computed.getPropertyValue(name)) * 1.3) + "px",
      );
  });
}
async function expectContainedControls(page: Page) {
  const overflow = await page
    .locator("main input, main select, main button")
    .evaluateAll((controls) =>
      controls
        .filter((control) => {
          if (control.closest("table, [role=tablist]")) return false;
          const main = control.closest("main")?.getBoundingClientRect();
          const box = control.getBoundingClientRect();
          return main && box.width > 0 && (box.left < main.left || box.right > main.right);
        })
        .map((control) => control.outerHTML),
    );
  expect(overflow).toEqual([]);
}
async function expectAdoptionKeyboard(page: Page, language: string) {
  const trigger = page.getByRole("button", {
    name:
      language === "en"
        ? "Adopt current supply configuration"
        : "Adoptar configuración actual del insumo",
    exact: true,
  });
  await expect(trigger).toBeEnabled();
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: language === "en" ? "Cancel" : "Cancelar", exact: true }),
  ).toBeFocused();
  await expect(dialog).toHaveCSS("opacity", "1");
  await expectNoAxeViolations(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
}
// Polls: the map fits and projects its pins a moment after it loads.
async function expectContainedMarker(page: Page) {
  const markers = page.locator(".maplibregl-marker a, .maplibregl-marker button");
  await expect
    .poll(() =>
      markers.evaluateAll(
        (items) =>
          items.length > 0 &&
          items.every((marker) => {
            const map = marker.closest(".maplibregl-map")?.getBoundingClientRect();
            const box = marker.getBoundingClientRect();
            return (
              map &&
              box.left >= map.left &&
              box.right <= map.right &&
              box.top >= map.top &&
              box.bottom <= map.bottom
            );
          }),
      ),
    )
    .toBe(true);
}
async function expectReadonlyCustody(page: Page, language: string) {
  await expect(
    page.getByText(
      language === "en" ? "Custody view · read only" : "Consulta de custodia · sólo lectura",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", {
      name: language === "en" ? "Observations" : "Observaciones",
      exact: true,
    }),
  ).toHaveCount(0);
  const refresh = page.getByRole("button", {
    name: language === "en" ? "Refresh status" : "Actualizar estado",
    exact: true,
  });
  await refresh.focus();
  await expect(refresh).toBeFocused();
  await page.keyboard.press("Enter");
  await expectNoAxeViolations(page);
  await expectStatusContained(page, language);
}
async function expectStatusContained(page: Page, language: string) {
  // The status shows in the page header and again in the lot card: both must stay inside main.
  const contained = await page
    .getByText(language === "en" ? "Draft · not dispatchable" : "Borrador · no despachable", {
      exact: true,
    })
    .evaluateAll((statuses) =>
      statuses.map((status) => {
        const main = status.closest("main")?.getBoundingClientRect();
        const box = status.getBoundingClientRect();
        return main !== undefined && box.left >= main.left && box.right <= main.right;
      }),
    );
  expect(contained.length).toBeGreaterThan(0);
  expect(contained.every(Boolean)).toBe(true);
}
async function expectPageKeyboard(page: Page, context: { path: string; language: string }) {
  if (context.path === "/inventory/lots/LOT-01") {
    await expectAdoptionKeyboard(page, context.language);
    await expectStatusContained(page, context.language);
  }
  if (context.path.includes("custody_location"))
    await expectReadonlyCustody(page, context.language);
}
function arrangeEdgeLocations(server: InventoryMock, path: string) {
  if (path !== "/inventory/locations") return;
  server.locationRows = [
    inventoryLocation({ geometry: { type: "Point", coordinates: [-100, 18] } }),
    inventoryLocation({
      id: "00000000-0000-4000-8000-000000000021",
      version: "00000000-0000-4000-8000-000000000022",
      code: "LOC-02",
      name: "Other store",
      geometry: { type: "Point", coordinates: [-98, 20] },
    }),
  ];
}

/** Inventory setup pages live in the hub's "Configuración del inventario" menu. */
async function openInventorySetup(page: Page, name: string | RegExp) {
  await page.getByRole("button", { name: "Configuración del inventario" }).click();
  await page.getByRole("menuitem", { name }).click();
}

test("W8–W11 router, incomplete draft, completion, ledger links and real MapLibre worker", async ({
  page,
  baseURL,
}) => {
  test.slow(); // a long journey across five screens and a real map worker
  const server = await installInventoryApi(page);
  const tiles = await interceptSyntheticTiles(page, baseURL ?? "http://127.0.0.1:4173");
  await observeMapWorkers(page);
  await page.goto("/inventory");
  await openInventorySetup(page, "Catálogo de insumos");
  await sortInventoryBy(page, {
    path: "/api/v1/supply-types/",
    column: "Código",
    ordering: "-code",
    clicks: 1,
  });
  const availability = page.getByRole("group", { name: "Estado", exact: true });
  await availability.getByRole("button", { name: "Desactivado", exact: true }).click();
  await expect
    .poll(() => server.reads.some((url) => new URL(url).searchParams.get("is_active") === "false"))
    .toBe(true);
  const all = availability.getByRole("button", { name: "Todos", exact: true });
  await all.click();
  // "Todos" returns to a query the table already cached, so it needs no new read: the URL and
  // the pressed segment are the observable result.
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL((url) => !url.searchParams.has("is_active"));
  await page.getByRole("link", { name: "SUP-01", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Nombre del protocolo" })).toHaveValue(
    "Synthetic protocol",
  );
  await page.goto("/inventory/lots");
  await sortInventoryBy(page, {
    path: "/api/v1/lots/",
    column: "Caducidad",
    ordering: "-expiry",
    clicks: 2,
  });
  await page.getByRole("button", { name: "Nuevo lote" }).click();
  await expect(
    page
      .getByRole("navigation", { name: "Ruta de navegación" })
      .getByText("Nuevo lote", { exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page.getByRole("textbox", { name: "Código", exact: true }).fill("LOT-NEW");
  await chooseOption(
    page,
    page.getByRole("combobox", { name: "Insumo", exact: true }),
    /Synthetic supply/,
  );
  await chooseOption(
    page,
    page.getByRole("combobox", { name: "Centro", exact: true }),
    /Synthetic center/,
  );
  await chooseOption(
    page,
    page.getByRole("combobox", { name: "Ubicación inicial", exact: true }),
    /Synthetic store/,
  );
  await page.getByRole("textbox", { name: "Cantidad inicial", exact: true }).fill("2");
  await page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(page.getByRole("heading", { name: "LOT-NEW", exact: true })).toBeVisible();
  // The dispatch requirements are always shown on the record (no toggle).
  await expect(page.getByRole("heading", { name: "Estado y requisitos" })).toBeVisible();
  await expect(page.getByText("Borrador · no despachable", { exact: true }).first()).toBeVisible();
  await page.getByRole("textbox", { name: "Especie", exact: true }).fill("Authored species");
  await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
  await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Cantidad inicial", exact: true })).toBeDisabled();
  // Record pages have no back link: the shell breadcrumb returns to the list.
  await page
    .getByRole("navigation", { name: "Ruta de navegación" })
    .getByRole("link", { name: "Lotes", exact: true })
    .click();
  await page.getByRole("link", { name: "2", exact: true }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === `/inventory/locations/${inventoryLocation().code}` &&
      url.searchParams.get("view") === "movements" &&
      url.searchParams.get("lot") === server.lot.id,
  );
  const stockTab = page.getByRole("tab", { name: "Existencias", exact: true });
  await stockTab.click();
  await expect(stockTab).toHaveAttribute("aria-selected", "true");
  await sortInventoryBy(page, {
    path: `/api/v1/locations/${INVENTORY_LOCATION}/stock/`,
    column: "Código",
    ordering: "-lot__code",
    clicks: 1,
  });
  // The stock quantity links to the ledger of that lot, piece and unit (operation ids are not shown).
  await page
    .getByRole("tabpanel", { name: "Existencias", exact: true })
    .getByRole("link", { name: "2", exact: true })
    .click();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get("view") === "movements" &&
      url.searchParams.get("lot") === server.lot.id &&
      url.searchParams.get("unit") === "piece",
  );
  await sortInventoryBy(page, {
    path: `/api/v1/locations/${INVENTORY_LOCATION}/movements/`,
    column: "Cantidad del movimiento",
    ordering: "-quantity",
    clicks: 2,
  });
  await expect
    .poll(() =>
      server.reads.some(
        (url) =>
          new URL(url).pathname === `/api/v1/locations/${INVENTORY_LOCATION}/movements/` &&
          new URL(url).searchParams.get("lot") === server.lot.id &&
          new URL(url).searchParams.get("unit") === "piece",
      ),
    )
    .toBe(true);
  expect(server.writes.map((write) => [write.method, write.csrf, write.organization])).toEqual([
    ["POST", "e2e-csrf", "norte"],
    ["PATCH", "e2e-csrf", "norte"],
  ]);
  const custody = inventoryLocation({
    id: "cd000000-0000-0000-0000-000000000098",
    code: "LOC-B",
    name: "Synthetic custody store",
  });
  server.locationRows.push(custody);
  await page.goto("/inventory/lots/LOT-NEW");
  await page
    .getByRole("textbox", { name: "Observaciones", exact: true })
    .fill("Private admission browser draft");
  await page.locator('a[href="/inventory"]').first().click();
  await openInventorySetup(page, /^Almacenes/);
  await page.getByRole("link", { name: custody.code, exact: true }).click();
  await page.getByRole("link", { name: "LOT-NEW", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`custody_location=${custody.id}`));
  await expect(
    page.getByText("Consulta de custodia · sólo lectura", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Observaciones", exact: true })).toHaveCount(0);
  await expectNoAxeViolations(page);
  // The hub links to the lots list.
  await page.locator('a[href="/inventory"]').first().click();
  await page.locator(`a[href^="/inventory/lots"]`).first().click();
  await page.getByRole("link", { name: "LOT-NEW", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Observaciones", exact: true })).toHaveValue(
    "Private admission browser draft",
  );
  server.emptyStockLocations.add(custody.id);
  await page.locator('a[href="/inventory"]').first().click();
  await openInventorySetup(page, /^Almacenes/);
  await page.getByRole("link", { name: custody.code, exact: true }).click();
  const beforeHistory = server.reads.length;
  await page.getByRole("tab", { name: "Movimientos", exact: true }).click();
  const historyCode = page
    .getByRole("tabpanel", { name: "Movimientos", exact: true })
    .getByRole("region", { name: "Filtros", exact: true })
    .getByRole("searchbox", { name: "Código", exact: true });
  await historyCode.fill("LOT-NEW");
  await historyCode.press("Enter");
  await expect
    .poll(() =>
      server.reads
        .slice(beforeHistory)
        .some(
          (url) =>
            new URL(url).pathname === `/api/v1/locations/${custody.id}/movements/` &&
            new URL(url).searchParams.get("lot_code") === "LOT-NEW",
        ),
    )
    .toBe(true);
  await expect(
    page.getByRole("region", { name: "Movimientos", exact: true }).getByRole("cell", {
      name: "Recepción de transferencia",
      exact: true,
    }),
  ).toBeVisible();
  expect(
    server.reads
      .slice(beforeHistory)
      .some((url) => new URL(url).pathname.startsWith("/api/v1/lots/")),
  ).toBe(false);
  await page.getByRole("link", { name: "LOT-NEW", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Custodia no disponible", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(historyCode).toHaveValue("LOT-NEW");
  expect(server.writes).toHaveLength(2);
  await page.goto("/inventory/locations");
  await sortInventoryBy(page, {
    path: "/api/v1/locations/",
    column: "Código",
    ordering: "-code",
    clicks: 1,
  });
  await expect(page.getByRole("group", { name: "Estado", exact: true })).toHaveCount(0);
  // Pins are links or, when several locations share a spot, one button that opens their list.
  await expect(
    page.locator(".maplibregl-marker a, .maplibregl-marker button").first(),
  ).toBeVisible();
  await expect.poll(async () => (await readMapWorkers(page)).messages).toBeGreaterThan(0);
  expect((await readMapWorkers(page)).errors).toEqual([]);
  expect(tiles.unexpectedOrigins).toEqual([]);
  await expectNoAxeViolations(page);
});

for (const language of LANGUAGES) {
  for (const theme of THEMES) {
    test(`inventory accessibility, focus and reflow: ${language}, ${theme}`, async ({
      page,
      baseURL,
    }) => {
      test.slow(); // dozens of screenshots and audits per cell
      await rememberPreferences(page, theme, language);
      const server = await installInventoryApi(page);
      await interceptSyntheticTiles(page, baseURL ?? "http://127.0.0.1:4173");
      await page.setViewportSize(small);
      await page.goto("/inventory/supplies");
      await expect(page.getByRole("link", { name: "SUP-01", exact: true })).toBeVisible();
      await expectNoHorizontalScroll(page);
      await expectContainedControls(page);
      await expectNoAxeViolations(page);
      await increaseText(page);
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page);
      const create = page.getByRole("button", {
        name: language === "en" ? "New supply" : "Nuevo insumo",
        exact: true,
      });
      await create.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      const code = dialog.getByRole("textbox", {
        name: language === "en" ? "Code" : "Código",
        exact: true,
      });
      await expect(
        dialog.getByRole("button", { name: language === "en" ? "Close" : "Cerrar", exact: true }),
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(code).toBeFocused();
      await expect(dialog).toHaveCSS("opacity", "1");
      const focusColors = await code.evaluate((input) => {
        const field = input.parentElement;
        const dialog = input.closest("[role=dialog]");
        if (!field || !dialog) throw new Error("Missing focused field boundary");
        const fieldStyle = getComputedStyle(field);
        return {
          foreground: getComputedStyle(input).color,
          background: fieldStyle.backgroundColor,
          ring: fieldStyle.outlineColor,
          ringStyle: fieldStyle.outlineStyle,
          ringWidth: fieldStyle.outlineWidth,
          adjacent: getComputedStyle(dialog).backgroundColor,
          dialogOpacity: getComputedStyle(dialog).opacity,
        };
      });
      const colorsPath = test.info().outputPath(`151-${language}-${theme}-focus.json`);
      await writeFile(colorsPath, JSON.stringify(focusColors));
      await test
        .info()
        .attach("focused-field-colors", { path: colorsPath, contentType: "application/json" });
      await attachInventoryScreenshot(page, `151-${language}-${theme}-focus`);
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page);
      await page.keyboard.press("Tab");
      await expect(
        dialog.getByRole("textbox", {
          name: language === "en" ? "Supply name" : "Nombre del insumo",
          exact: true,
        }),
      ).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(create).toBeFocused();
      await create.click();
      await expectInventoryFooter(page, language, "supply");
      await expect(create).toBeFocused();
      for (const path of [
        "/inventory/lots",
        "/inventory/lots/LOT-01",
        "/inventory/locations/LOC-01",
        "/inventory/locations/LOC-01?view=movements",
        `/inventory/lots/LOT-01?custody_location=${INVENTORY_LOCATION}`,
        "/inventory/locations",
      ]) {
        arrangeEdgeLocations(server, path);
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectNoHorizontalScroll(page);
        await increaseText(page);
        await expectNoHorizontalScroll(page);
        await expectContainedControls(page);
        await expectNoAxeViolations(page);
        await expectInventoryPageActions(page, { path, language });
      }
      await attachInventoryScreenshot(page, `151-${language}-${theme}-320`, true);
      for (const width of [1280, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        await expectNoHorizontalScroll(page);
        await attachInventoryScreenshot(page, `151-${language}-${theme}-${String(width)}`, true);
      }
      // Nearby locations share one pin (a button that offers their list); at a wider map they
      // stay separate pins. Either way the first pin is a keyboard stop.
      const mapMarker = page.locator(".maplibregl-marker a, .maplibregl-marker button").first();
      for (const width of [1440, 320]) {
        await page.setViewportSize({ width, height: 800 });
        // The map fits its pins when it loads and keeps its view on resize: reload at each width.
        await page.reload();
        await mapMarker.scrollIntoViewIfNeeded();
        await expectContainedMarker(page);
        await mapMarker.focus();
        await expect(mapMarker).toBeFocused();
        await attachInventoryScreenshot(page, `151-${language}-${theme}-${String(width)}-map`);
      }
    });
  }
}

async function expectInventoryPageActions(
  page: Page,
  { path, language }: { path: string; language: string },
) {
  await expectPageKeyboard(page, { path, language });
  if (path !== "/inventory/locations") return;
  const trigger = page.getByRole("button", {
    name: language === "en" ? "New location" : "Nueva ubicación",
    exact: true,
  });
  await trigger.click();
  await expectInventoryFooter(page, language, "location");
  await expect(trigger).toBeFocused();
}
