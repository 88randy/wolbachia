import { test, expect } from "./fixtures/test";
import type { Page } from "@playwright/test";
import type { Schemas } from "@wolbachia/api-client";
import { messages } from "@wolbachia/i18n";
import { installTransferApi } from "./fixtures/transfer-mock";
import { chooseOption } from "./fixtures/combobox";
import {
  expectNoAxeViolations,
  expectNoHorizontalScroll,
  rememberPreferences,
  THEMES,
} from "./fixtures/a11y";
import {
  preparationStock,
  preparationLocations,
} from "../src/inventory/transfers/new/preparation-fixtures";

type Choice = Schemas["TransferPreparationStock"];
const es = messages["es-MX"];
const bulk: Choice = {
  ...preparationStock,
  lot_id: "33700000-0000-4000-8000-0000000000b1",
  lot_code: "L-2616",
  piece_id: null,
  piece_code: null,
  piece_ordinal: null,
  supply_label: "Papeletas",
  unit: "piece",
  identity_kind: "lot",
  available: "100.000000",
};
const blocked: Choice = {
  ...bulk,
  lot_id: "33700000-0000-4000-8000-0000000000b2",
  lot_code: "Q-007",
  supply_label: "Químico",
  available: "5.000000",
  blocked_by: [{ code: "insecticide_free_required", params: {} }],
};
const catalog = [preparationStock, bulk, blocked];

/** The stock read answers by code like the server: substring search over lot and piece codes. */
async function stockByCode(page: Page) {
  await page.route("**/api/v1/transfers/preparation-stock/**", (route) => {
    const search = (new URL(route.request().url()).searchParams.get("search") ?? "").toLowerCase();
    const results = catalog.filter((row) =>
      [row.lot_code, row.piece_code ?? ""].some((code) => code.toLowerCase().includes(search)),
    );
    return route.fulfill({ json: { count: results.length, next: null, previous: null, results } });
  });
}
async function openDraft(page: Page) {
  await installTransferApi(page);
  await stockByCode(page);
  await page.goto("/inventory/transfers/new");
  await chooseOption(
    page,
    page.getByRole("combobox", { name: es["transfers.new.origin"], exact: true }),
    preparationLocations[0]?.name ?? "",
  );
  await chooseOption(
    page,
    page.getByRole("combobox", { name: es["transfers.new.destination"], exact: true }),
    preparationLocations[1]?.name ?? "",
  );
  const input = page.getByRole("textbox", { name: es["transfers.new.scanLabel"], exact: true });
  await expect(input).toBeVisible();
  return input;
}
/** A keyboard wedge types the label character by character and ends with Enter. */
async function wedge(page: Page, code: string) {
  await page.keyboard.type(code);
  await page.keyboard.press("Enter");
}

test("W12 keyboard-wedge burst adds pieces, lots, a blocked lot and an unknown code, keyboard only", async ({
  page,
}) => {
  await rememberPreferences(page, "light", "es-MX");
  const input = await openDraft(page);
  await input.click();
  await wedge(page, "wbf:1:paddle:OT-337");
  await wedge(page, "L-2616");
  await wedge(page, "Q-007");
  await wedge(page, "ZZ-999");
  const items = page.getByRole("list", { name: es["transfers.new.section.items"] });
  await expect(items.locator(":scope > li")).toHaveCount(3);
  await expect(items).toContainText("OT-337");
  await expect(items).toContainText("L-2616");
  await expect(items).toContainText(es["transfers.new.lineBlocked"]);
  await expect(
    page.getByText(es["transfers.new.scanUnknown"].replace("{code}", "ZZ-999")),
  ).toBeVisible();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(
    page.getByRole("button", { name: es["transfers.new.submit"], exact: true }),
  ).toHaveAttribute("aria-disabled", "true");
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page);
});

// Screenshots for the kit review (#405): W12_SHOTS=docs/ui-kit/screens/405 npx playwright test w-12-scan
const SHOTS = process.env["W12_SHOTS"];
for (const theme of THEMES)
  for (const width of [1440, 1024])
    test(`W12 scan-first screenshot ${theme} ${String(width)}`, async ({ page }) => {
      test.skip(!SHOTS, "screenshots only when W12_SHOTS is set");
      await rememberPreferences(page, theme, "es-MX");
      await page.setViewportSize({ width, height: 1500 });
      const input = await openDraft(page);
      await input.click();
      await wedge(page, "OT-337");
      await wedge(page, "L-2616");
      await wedge(page, "Q-007");
      await wedge(page, "ZZ-999");
      await expect(
        page.getByRole("list", { name: es["transfers.new.section.items"] }),
      ).toContainText("Q-007");
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS ?? "."}/w12-scan-${String(width)}-${theme}.png` });
    });
