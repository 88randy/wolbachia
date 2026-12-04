import type { Page } from "@playwright/test";
import { messages } from "@wolbachia/i18n";
import { test, expect } from "./fixtures/test";
import { chooseOption } from "./fixtures/combobox";
import {
  DISCREPANCY_CODE,
  PIECE_ID,
  PIECE_LABEL,
  VOID_REASON,
  WRITE_OFF_ID,
  installAllocationApi,
} from "./fixtures/allocation-mock";
import type { AllocationMock } from "./fixtures/allocation-mock";
import {
  LANGUAGES,
  THEMES,
  rememberPreferences,
  expectNoAxeViolations,
  expectNoHorizontalScroll,
} from "./fixtures/a11y";

type Language = (typeof LANGUAGES)[number];
const PHONE = { width: 320, height: 700 };
const DELIVERY_PATH = "/inventory/assignments/new?date=2026-11-03";

async function selectPiece(page: Page, language: Language) {
  const text = messages[language];
  await page.goto(DELIVERY_PATH);
  await chooseOption(
    page,
    page.getByRole("combobox", { name: text["allocation.assignment.courier"], exact: true }),
    "Luis",
  );
  await chooseOption(
    page,
    page.getByRole("combobox", { name: text["allocation.assignment.origin"], exact: true }),
    "Synthetic store",
  );
  await page
    .getByRole("textbox", { name: text["allocation.assignment.scan"], exact: true })
    .fill("LOT-01");
  await page
    .getByRole("textbox", { name: text["allocation.assignment.scan"], exact: true })
    .press("Enter");
  await chooseOption(
    page,
    page.getByRole("combobox", { name: text["allocation.piece.label"], exact: true }),
    PIECE_LABEL,
  );
}

async function openWriteOffVoid(page: Page, language: Language) {
  const text = messages[language];
  await page.goto("/inventory/write-offs");
  const row = page.getByRole("row").filter({ hasText: "LOT-01" });
  await row.getByRole("button", { name: text["common.actions.more"], exact: true }).click();
  await page.getByRole("menuitem", { name: text["allocation.writeOff.void"], exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText(
      text["voiding.writeOff.lotConsequence"].replace("{location}", "Synthetic store"),
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: text["common.actions.cancel"], exact: true }),
  ).toBeFocused();
  await expect(
    dialog.getByRole("button", { name: text["voiding.dialog.confirm"], exact: true }),
  ).toBeDisabled();
  await dialog
    .getByRole("combobox", { name: text["voiding.dialog.reasonLabel"], exact: true })
    .selectOption("other");
  await dialog.getByRole("textbox").fill(VOID_REASON);
  return dialog;
}

async function showVoided(page: Page, language: Language) {
  const text = messages[language];
  await page.getByRole("button", { name: text["table.filters.button"], exact: true }).click();
  await page
    .getByRole("switch", { name: text["table.filters.includeVoided"], exact: true })
    .check();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL((url) => url.searchParams.get("include_voided") === "true");
  await expect(page.getByText(VOID_REASON, { exact: false })).toBeVisible();
}

test("W15–W17: selected piece survives a conflict, the exact closed discrepancy opens, and void keeps its audit", async ({
  page,
}) => {
  await rememberPreferences(page, "light", "es-MX");
  const server = await installAllocationApi(page);
  await selectPiece(page, "es-MX");
  const save = page.getByRole("button", {
    name: messages["es-MX"]["allocation.assignment.create"],
    exact: true,
  });
  await save.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByText(messages["es-MX"]["allocation.command.conflictKept"], { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: messages["es-MX"]["allocation.piece.label"], exact: true }),
  ).toHaveText(PIECE_LABEL);
  await save.click();
  await expect(
    page.getByText(messages["es-MX"]["allocation.assignment.created"], { exact: true }),
  ).toBeVisible();
  const assignments = server.writes.filter(
    (write) => write.path === "/api/v1/courier-assignments/",
  );
  expect(assignments).toHaveLength(2);
  expect(assignments[1]).toMatchObject({
    headers: { "x-csrftoken": "e2e-csrf", "x-organization": "norte" },
    body: { lines: [{ piece_id: PIECE_ID, quantity: "1" }] },
  });
  await page.goto("/inventory/reconciliations");
  await page
    .getByRole("row")
    .filter({ hasText: "+1" })
    .getByRole("button", { name: "Más opciones", exact: true })
    .click();
  await page
    .getByRole("menuitem", {
      name: messages["es-MX"]["allocation.reconciliation.openDiscrepancy"],
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(
    (url) => url.pathname === `/inventory/discrepancies/${DISCREPANCY_CODE}`,
  );
  await expect(page.getByRole("heading", { name: DISCREPANCY_CODE, exact: true })).toBeVisible();
  await expect(page.locator("span").filter({ hasText: /^Cerrada$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Resolver", exact: true })).toHaveCount(0);
  expect(
    server.reads.some((url) => new URL(url).searchParams.get("code") === DISCREPANCY_CODE),
  ).toBe(true);
  const dialog = await openWriteOffVoid(page, "es-MX");
  await dialog
    .getByRole("button", { name: messages["es-MX"]["voiding.dialog.confirm"], exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(VOID_REASON, { exact: false })).toHaveCount(0);
  await showVoided(page, "es-MX");
  const voidedRow = page.getByRole("row").filter({ hasText: VOID_REASON });
  await expect(voidedRow).toContainText("Synthetic warehouse supervisor");
  await expect(voidedRow).toContainText(messages["es-MX"]["status.label.voided"]);
  expect(
    await voidedRow
      .locator("td")
      .first()
      .locator("span")
      .first()
      .evaluate((cell) => getComputedStyle(cell).textDecorationLine),
  ).toContain("line-through");
  expect(
    server.writes.filter((write) => write.path === `/api/v1/write-offs/${WRITE_OFF_ID}/void/`),
  ).toEqual([
    expect.objectContaining({
      method: "POST",
      body: { command_id: expect.any(String), reason_code: "other", reason: VOID_REASON },
    }),
  ]);
});

/** Expand actual translated copy by 30%; identifiers and numeric facts stay intact. */
async function increaseText(page: Page) {
  await page.evaluate(() => {
    function isCopy(node: Text) {
      const element = node.parentElement;
      if (!element?.closest("main, [role=dialog], dialog")) return false;
      if (element.closest("script, style, svg, code, time, [translate=no], .font-mono"))
        return false;
      if (/^(?:[A-Z]+-[\w-]+|[\da-f-]{36})$/.test(node.textContent.trim())) return false;
      return /[a-záéíóúñ]/i.test(node.textContent);
    }
    function expand(node: Text) {
      const text = node.textContent;
      const expanded = text + " " + text.trim().slice(0, Math.ceil(text.trim().length * 0.3));
      node.textContent = expanded;
      const labelled = node.parentElement?.closest("[aria-label]");
      const name = labelled?.getAttribute("aria-label");
      if (name?.includes(text.trim()))
        labelled?.setAttribute("aria-label", name.replace(text.trim(), expanded.trim()));
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (isCopy(node)) nodes.push(node);
    }
    nodes.forEach(expand);
  });
}

async function expectContainedControls(page: Page) {
  const overflowing = await page
    .locator(
      "main input, main select, main textarea, main button, dialog input, dialog select, dialog textarea, dialog button",
    )
    .evaluateAll((controls) =>
      controls
        .filter((control) => {
          if (control.closest("table")) return false;
          const box = control.getBoundingClientRect();
          return (
            box.width > 0 && (box.left < 0 || box.right > document.documentElement.clientWidth)
          );
        })
        .map((control) => control.outerHTML),
    );
  expect(overflowing).toEqual([]);
}

async function audit(page: Page, name: string) {
  await expectNoHorizontalScroll(page);
  if (name.endsWith("-W17")) await capture(page, name + "-baseline");
  await increaseText(page);
  await expectNoHorizontalScroll(page);
  await expectContainedControls(page);
  // Focus moves can leave the page scrolled so the sticky footer covers half a control, and where
  // depends on the font: audit the page from the top, as the screenshot does.
  await page.locator("main").evaluate((main) => {
    main.scrollTo(0, 0);
  });
  await expectNoAxeViolations(page);
  await capture(page, name);
}

async function capture(page: Page, name: string) {
  const path = test.info().outputPath(name + ".png");
  await page.screenshot({ path, fullPage: true });
  await test.info().attach(name, { path, contentType: "image/png" });
}

async function auditWriteOffs(
  page: Page,
  context: { language: Language; name: string },
  server: AllocationMock,
) {
  const dialog = await openWriteOffVoid(page, context.language);
  await audit(page, context.name + "-void-dialog");
  const cancel = dialog.locator("[data-void-cancel]");
  await cancel.scrollIntoViewIfNeeded();
  await expect(cancel).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  server.loss = {
    ...server.loss,
    is_voided: true,
    voided_at: "2026-11-06T12:00:00Z",
    voided_by_name: "Synthetic warehouse supervisor",
    void_reason_code: "other",
    void_reason: VOID_REASON,
  };
  for (const route of ["/inventory/write-offs", "/lab/write-offs"]) {
    await page.goto(route + "?include_voided=true");
    await expect(page.getByText(VOID_REASON, { exact: false })).toBeVisible();
    await audit(page, context.name + (route.startsWith("/lab") ? "-W39" : "-W17"));
  }
}

for (const language of LANGUAGES) {
  for (const theme of THEMES) {
    test(`W15/W16/W14: ${language}, ${theme}, 320px and 30% longer text`, async ({ page }) => {
      await rememberPreferences(page, theme, language);
      await installAllocationApi(page);
      await page.setViewportSize(PHONE);
      const name = `357-${language}-${theme}-320`;
      await selectPiece(page, language);
      await audit(page, name + "-W15-piece");
      await page.goto("/inventory/reconciliations");
      await expect(page.getByRole("row").filter({ hasText: "+1" })).toBeVisible();
      await audit(page, name + "-W16");
      await page.goto(`/inventory/discrepancies/${DISCREPANCY_CODE}`);
      await expect(
        page.getByRole("heading", { name: DISCREPANCY_CODE, exact: true }),
      ).toBeVisible();
      await audit(page, name + "-W14-closed");
    });
    test(`W17/W39: ${language}, ${theme}, 320px and 30% longer text`, async ({ page }) => {
      await rememberPreferences(page, theme, language);
      const server = await installAllocationApi(page);
      await page.setViewportSize(PHONE);
      const name = `357-${language}-${theme}-320`;
      await auditWriteOffs(page, { language, name }, server);
    });
  }
}
