import type { Page, TestInfo } from "@playwright/test";
import { messages } from "@wolbachia/i18n";
import { expect, test } from "./fixtures/test";
import {
  THEMES,
  LANGUAGES,
  rememberPreferences,
  expectNoAxeViolations,
  expectExpandedTextReflow,
} from "./fixtures/a11y";
import {
  mockSchedulingJourney,
  BLOCK_CODE,
  CLOCK,
  COURIER_ID,
  DESTINATION_ID,
  IMPORT_ID,
  PROTOCOL,
  QUADRANT_CODE,
  QUADRANT_ID,
  TASK_ID,
  UPLOAD_ID,
  WEEK,
} from "./w-16-api";

const PHONE = { width: 320, height: 800 };
const DESKTOP = { width: 1280, height: 1400 };

async function expectMainReflow(page: Page, context: string) {
  await expect
    .configure({ soft: true, message: context })
    .poll(() =>
      page.getByRole("main").evaluate((element) => element.scrollWidth - element.clientWidth),
    )
    .toBe(0);
}

async function attachScreen(page: Page, testInfo: TestInfo, screen: string) {
  await page.setViewportSize(DESKTOP);
  await expect(page.getByRole("separator")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expectMainReflow(page, `${screen}: desktop main reflow`);
  if (screen === "W27") {
    await expect(page.locator('main a[href^="/quadrants/risk/import"]')).toBeInViewport({
      ratio: 1,
    });
  }
  await page.getByRole("main").evaluate((element) => {
    element.scrollTop = 0;
  });
  const path = testInfo.outputPath(`${screen}.png`);
  await page.screenshot({ path, fullPage: true, animations: "disabled" });
  await testInfo.attach(screen, { path, contentType: "image/png" });
  await page.setViewportSize(PHONE);
  await expect(page.getByRole("separator")).toHaveCount(0);
}

for (const theme of THEMES) {
  for (const language of LANGUAGES) {
    test(`W25-W27 keyboard assignment, conflict and risk import: ${theme}, ${language}`, async ({
      page,
    }, testInfo) => {
      const copy = messages[language];
      await page.clock.setFixedTime(new Date(CLOCK));
      await rememberPreferences(page, theme, language);
      const server = await mockSchedulingJourney(page);
      await page.setViewportSize(PHONE);

      await page.goto(`/quadrants/assignments?week=${WEEK}`);
      await expect(
        page.getByRole("heading", { name: copy["scheduling.assign.title"], exact: true }),
      ).toBeVisible();
      const source = page.getByRole("region", { name: "Courier Ada", exact: true });
      await expect(source).toContainText(QUADRANT_CODE);
      await expect(source).toContainText(
        copy["scheduling.assign.loadPeak"].replace("{load}", "2").replace("{target}", "40"),
      );
      const move = source.getByRole("button", {
        name: copy["scheduling.assign.moveAria"].replace("{code}", QUADRANT_CODE),
      });
      await move.focus();
      await page.keyboard.press("Enter");
      const moveDialog = page.getByRole("dialog", {
        name: copy["scheduling.assign.moveTitle"].replace("{code}", QUADRANT_CODE),
        exact: true,
      });
      await expect(moveDialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(move).toBeFocused();
      await expect(move).toHaveCSS("outline-style", "solid");
      await page.keyboard.press("Enter");
      await moveDialog.getByRole("combobox").press("Enter");
      const moveSearch = page
        .getByRole("dialog", { name: "", exact: true })
        .getByPlaceholder(copy["table.filters.searchPlaceholder"], { exact: true });
      await expect(moveSearch).toBeFocused();
      await moveSearch.fill("Courier Beto");
      await moveSearch.press("Enter");
      await expect(moveSearch).not.toBeVisible();
      await expect(moveDialog.getByRole("combobox")).toContainText("Courier Beto");
      await moveDialog
        .getByRole("button", { name: copy["scheduling.assign.moveConfirm"], exact: true })
        .press("Enter");
      await expect(moveDialog).not.toBeVisible();
      await expect(page.getByRole("region", { name: "Courier Beto", exact: true })).toContainText(
        QUADRANT_CODE,
      );
      await expect(
        page.getByRole("region", { name: "Courier Beto", exact: true }).getByRole("button", {
          name: copy["scheduling.assign.moveAria"].replace("{code}", QUADRANT_CODE),
          exact: true,
        }),
      ).toBeFocused();
      expect(server.commands[0]).toEqual({
        path: "/api/v1/quadrant-assignments/",
        body: { expected_revision: 1, quadrant_id: QUADRANT_ID, courier_id: DESTINATION_ID },
      });
      const saved = page.getByRole("region", { name: copy["ui.toast.label"], exact: true });
      await expect(saved).toContainText(QUADRANT_CODE);
      await expect(saved).toHaveAttribute("aria-live", "polite");
      await expectNoAxeViolations(page);
      await attachScreen(page, testInfo, "W25");
      await expectExpandedTextReflow(page);
      await expectMainReflow(page, "W25: phone with expanded text");

      await page.goto(`/quadrants/schedule?week=${WEEK}&day=${WEEK}&courier=${COURIER_ID}`);
      await expect(
        page.getByRole("table", { name: copy["scheduling.plan.matrixTitle"], exact: true }),
      ).toBeVisible();
      const destination = page.getByRole("combobox", {
        name: copy["scheduling.reassign.to"],
        exact: true,
      });
      await destination.press("Enter");
      const destinationSearch = page
        .getByRole("dialog", { name: "", exact: true })
        .getByPlaceholder(copy["table.filters.searchPlaceholder"], { exact: true });
      await expect(destinationSearch).toBeFocused();
      await destinationSearch.fill("Courier Beto");
      await destinationSearch.press("Enter");
      await expect(destinationSearch).not.toBeVisible();
      await expect(destination).toContainText("Courier Beto");
      // The popover returns focus to its trigger when it closes; move on only after that.
      await expect(destination).toBeFocused();
      const reassign = page.getByRole("button", {
        name: copy["scheduling.reassign.apply"].replace("{count}", "2"),
        exact: true,
      });
      await reassign.focus();
      await page.keyboard.press("Enter");
      const confirm = page.getByRole("dialog");
      await expect(
        confirm.getByRole("button", { name: copy["common.actions.cancel"], exact: true }),
      ).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(reassign).toBeFocused();
      await page.keyboard.press("Enter");
      await confirm
        .getByRole("button", { name: copy["scheduling.reassign.confirm"], exact: true })
        .press("Enter");
      const ownership = page
        .getByRole("status")
        .filter({ hasText: copy["scheduling.reassign.owners"] });
      await expect(
        ownership.getByText(copy["scheduling.reassign.review"], { exact: true }),
      ).toBeVisible();
      await expect(page.getByText(copy["scheduling.error.changed"], { exact: true })).toHaveCount(
        0,
      );
      await expect(
        ownership.getByRole("listitem").filter({ hasText: "OV-158-B:check:2026-11-09" }),
      ).toContainText("Courier Cora");
      await expect(destination).toContainText("Courier Beto");
      expect(
        server.commands.filter(({ path }) => path.endsWith("/reassign-pending/")),
      ).toHaveLength(1);
      await expectNoAxeViolations(page);
      await attachScreen(page, testInfo, "W26");
      const retry = page.getByRole("button", {
        name: copy["scheduling.reassign.apply"].replace("{count}", "1"),
        exact: true,
      });
      await retry.press("Enter");
      await confirm
        .getByRole("button", { name: copy["scheduling.reassign.confirm"], exact: true })
        .press("Enter");
      await expect(page.getByText(copy["scheduling.reassign.done"], { exact: true })).toBeVisible();
      expect(server.commands.at(-1)).toEqual({
        path: "/api/v1/schedule/reassign-pending/",
        body: { expected_revision: 5, task_ids: [TASK_ID], courier: DESTINATION_ID },
      });
      await expectExpandedTextReflow(page);
      await expectMainReflow(page, "W26: phone with expanded text");

      await page.goto(`/quadrants/risk?week=${WEEK}&code=${BLOCK_CODE}`);
      const risks = page.getByRole("table", { name: copy["scheduling.risk.caption"], exact: true });
      await expect(risks).toContainText("Baseline rule");
      const importLink = page.getByRole("link", {
        name: copy["scheduling.risk.import"],
        exact: true,
      });
      await importLink.focus();
      await page.keyboard.press("Enter");
      await page
        .getByRole("button", { name: copy["common.actions.next"], exact: true })
        .press("Enter");
      await page.getByLabel(copy["scheduling.import.file"], { exact: true }).setInputFiles({
        name: "risk-158.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(`block_code,category,protocol\n${BLOCK_CODE},high,${PROTOCOL}\n`),
      });
      await page
        .getByRole("button", { name: copy["scheduling.import.preview"], exact: true })
        .press("Enter");
      await expect(
        page.getByRole("heading", { name: copy["scheduling.import.step3"], exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("table", { name: copy["scheduling.import.step3"], exact: true }),
      ).toContainText(PROTOCOL);
      expect(server.commands.at(-1)).toEqual({
        path: "/api/v1/risk-category-imports/",
        body: { upload_id: UPLOAD_ID, week: WEEK, source: "official_import" },
      });
      expect(server.commands.some(({ path }) => path.endsWith("/apply/"))).toBe(false);
      await expectNoAxeViolations(page);
      const apply = page.getByRole("button", {
        name: copy["scheduling.import.apply"],
        exact: true,
      });
      await apply.press("Enter");
      const applyDialog = page.getByRole("dialog");
      await expect(
        applyDialog.getByRole("button", { name: copy["common.actions.cancel"], exact: true }),
      ).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(apply).toBeFocused();
      await page.keyboard.press("Enter");
      await applyDialog
        .getByRole("button", { name: copy["scheduling.import.apply"], exact: true })
        .press("Enter");
      await expect(
        page.getByText(copy["scheduling.import.applied"].replace("{count}", "1"), { exact: true }),
      ).toBeVisible();
      expect(server.commands.at(-1)).toEqual({
        path: `/api/v1/risk-category-imports/${IMPORT_ID}/apply/`,
        body: { expected_revision: 1 },
      });
      await page
        .getByRole("link", { name: copy["scheduling.import.seeResult"], exact: true })
        .press("Enter");
      await expect(risks).toContainText(PROTOCOL);
      await expect(risks).toContainText(copy["scheduling.risk.sourceOfficial"]);
      await expectNoAxeViolations(page);
      await attachScreen(page, testInfo, "W27");
      await expectExpandedTextReflow(page);
      await expectMainReflow(page, "W27: phone with expanded text");
    });
  }
}
