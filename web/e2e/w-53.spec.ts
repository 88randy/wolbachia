import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { messages } from "@wolbachia/i18n";
import { expect, test } from "./fixtures/test";
import {
  LANGUAGES,
  THEMES,
  expectExpandedTextReflow,
  expectNoAxeViolations,
  expectNoHorizontalScroll,
  rememberPreferences,
} from "./fixtures/a11y";
import {
  BAG_CODE,
  BLOCK_CODE,
  CENTER_ID,
  CLOCK,
  LAB_COUNT,
  POINT_CODE,
  QUADRANT_ID,
  READING_ID,
  WEEK,
  mockEntomologyJourney,
} from "./w-53-api";

const DASHBOARD_PATH = `/dashboards/entomology?week=${WEEK}`;
const WIDTHS = [1280, 1440];
const CAPTURE_HEIGHT = 1280;

async function openDashboard(
  page: Page,
  {
    theme = "light",
    language = "en",
    path = DASHBOARD_PATH,
  }: {
    theme?: (typeof THEMES)[number];
    language?: (typeof LANGUAGES)[number];
    path?: string;
  } = {},
) {
  await rememberPreferences(page, theme, language);
  await page.clock.install({ time: new Date(CLOCK) });
  await mockEntomologyJourney(page);
  await page.goto(path);
  await expect(
    page.getByRole("list", {
      name: messages[language]["analytics.w53.summary"],
    }),
  ).toBeVisible();
}

test("R8: four links reach B-4471 and its laboratory count without a field count", async ({
  page,
}) => {
  const origin = `${DASHBOARD_PATH}&center=${CENTER_ID}&quadrant=${QUADRANT_ID}&page=2&view=table`;
  await openDashboard(page, { path: origin });
  // 1: the block tile of the heat map opens the side panel; the dashboard stays behind it.
  await page
    .getByRole("list", { name: "Heat map by block" })
    .getByRole("link", { name: new RegExp(`^${BLOCK_CODE}`) })
    .click();
  const panel = page.getByRole("dialog");
  const point = panel.getByRole("link", { name: POINT_CODE, exact: true });
  await expect(point).toBeVisible();
  await expect(page.getByRole("list", { name: "Laboratory summary" })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/field count|conteo de campo/i);

  await point.click();
  const reading = panel.getByRole("table").getByRole("link");
  await expect(reading).toBeVisible();

  await reading.click();
  await expect(page).toHaveURL(new RegExp(`reading=${READING_ID}`));
  await expect(panel.getByRole("navigation", { name: "Drill-down path" })).toContainText(
    POINT_CODE,
  );
  const bag = panel.getByRole("link", { name: new RegExp(BAG_CODE) });
  await expect(bag).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/field count|conteo de campo/i);

  await bag.click();
  await expect(page).toHaveURL(/\/dashboards\/entomology\/counts\?/);
  await expect(page.getByRole("heading", { name: `Bag ${BAG_CODE}`, exact: true })).toBeVisible();
  const counts = page.getByRole("table");
  await expect(counts.getByRole("columnheader", { name: "Lab count", exact: true })).toBeVisible();
  await expect(counts.getByRole("cell", { name: String(LAB_COUNT), exact: true })).toBeVisible();
  const firstCount = counts.getByRole("row").nth(1);
  await expect(firstCount).toContainText(String(LAB_COUNT));
  await expect(firstCount).toContainText("Current");
  await expect(counts.getByRole("row").nth(2)).toContainText("Not current");
  const breadcrumb = page.getByRole("navigation", { name: "Drill-down path" });
  await expect(breadcrumb).toContainText(BLOCK_CODE);
  await expect(breadcrumb).toContainText(POINT_CODE);
  await expect(breadcrumb).toContainText(BAG_CODE);
  await expect(page.getByRole("main")).not.toContainText(/field count|conteo de campo/i);
  await page.getByRole("link", { name: "Back to entomology", exact: true }).click();
  await expect(page).toHaveURL(origin);
});

for (const theme of THEMES) {
  for (const language of LANGUAGES) {
    test(`W53 chart and keyboard table: ${theme}, ${language}, desktop and 320 px expanded text`, async ({
      page,
    }, testInfo) => {
      await openDashboard(page, { theme, language });
      const blocks = page.locator("#entomology-blocks");
      const tableToggle = blocks.getByRole("button", {
        name: messages[language]["analytics.chart.showTable"],
        exact: true,
      });
      await tableToggle.focus();
      await page.keyboard.press("Enter");
      const table = blocks.getByRole("table");
      await expect(table).toBeVisible();
      const headers = await table.getByRole("columnheader").allTextContents();
      const averageColumn = headers.indexOf(messages[language]["analytics.w53.average"]);
      expect(averageColumn).toBeGreaterThanOrEqual(0);
      const metric = table
        .getByRole("row")
        .filter({ hasText: BLOCK_CODE })
        // The block code is the row header (`th`), so data cells start one column later.
        .getByRole("cell")
        .nth(averageColumn - 1)
        .getByRole("link", { name: String(LAB_COUNT), exact: true });
      await metric.focus();
      await expect(metric).toBeFocused();
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        const tops = await page
          .getByRole("list", { name: messages[language]["analytics.w53.summary"] })
          .getByRole("listitem")
          .evaluateAll((cards) =>
            cards.map((card) => Math.round(card.getBoundingClientRect().top)),
          );
        expect(tops).toHaveLength(6);
        expect(new Set(tops).size).toBe(1);
        await expectNoHorizontalScroll(page);
        await expectNoAxeViolations(page);
        if (language === "es-MX") {
          await page.setViewportSize({ width, height: CAPTURE_HEIGHT });
          await page.getByRole("main").evaluate((main) => {
            main.scrollTop = 0;
            main.querySelectorAll("*").forEach((element) => {
              element.scrollLeft = 0;
            });
          });
          const filename = `38-w53-${theme}-${String(width)}.png`;
          const path =
            process.env["E2E_SCREENSHOTS"] === "1"
              ? fileURLToPath(new URL(`../../docs/screenshots/${filename}`, import.meta.url))
              : testInfo.outputPath(filename);
          await page.screenshot({ path, fullPage: true });
        }
      }
      await page.setViewportSize({ width: 320, height: 900 });
      await expectNoAxeViolations(page);
      await expectExpandedTextReflow(page);
    });
  }
}
