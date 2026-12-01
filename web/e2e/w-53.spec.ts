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
  CLOCK,
  LAB_COUNT,
  POINT_CODE,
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
  }: {
    theme?: (typeof THEMES)[number];
    language?: (typeof LANGUAGES)[number];
  } = {},
) {
  await rememberPreferences(page, theme, language);
  await page.clock.install({ time: new Date(CLOCK) });
  await mockEntomologyJourney(page);
  await page.goto(DASHBOARD_PATH);
  await expect(
    page.getByRole("list", {
      name: messages[language]["analytics.w53.summary"],
    }),
  ).toBeVisible();
}

test("R8: four links reach B-4471 and its laboratory count without a field count", async ({
  page,
}) => {
  await openDashboard(page);
  await page.getByRole("link", { name: new RegExp(`${BLOCK_CODE}.*${String(LAB_COUNT)}`) }).click();
  const point = page.getByRole("link", { name: POINT_CODE, exact: true });
  await expect(point).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/field count|conteo de campo/i);

  await point.click();
  const reading = page.getByRole("table").getByRole("link");
  await expect(reading).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/field count|conteo de campo/i);

  await reading.click();
  await expect(page).toHaveURL(new RegExp(`reading=${READING_ID}`));
  const bag = page.getByRole("link", { name: new RegExp(BAG_CODE) });
  await expect(bag).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/field count|conteo de campo/i);

  await bag.click();
  await expect(page.getByRole("heading", { name: `Bag ${BAG_CODE}`, exact: true })).toBeVisible();
  const counts = page.getByRole("table");
  await expect(counts.getByRole("columnheader", { name: "Lab count", exact: true })).toBeVisible();
  await expect(counts.getByRole("cell", { name: String(LAB_COUNT), exact: true })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/field count|conteo de campo/i);
});

for (const theme of THEMES) {
  for (const language of LANGUAGES) {
    test(`W53 chart and keyboard table: ${theme}, ${language}, desktop and 320 px expanded text`, async ({
      page,
    }) => {
      await openDashboard(page, { theme, language });
      const tableToggle = page.getByRole("button", {
        name: messages[language]["analytics.chart.showTable"],
        exact: true,
      });
      await tableToggle.focus();
      await page.keyboard.press("Enter");
      const table = page.getByRole("table");
      await expect(table).toBeVisible();
      const headers = await table.getByRole("columnheader").allTextContents();
      const averageColumn = headers.indexOf(messages[language]["analytics.w53.average"]);
      expect(averageColumn).toBeGreaterThanOrEqual(0);
      const metric = table
        .getByRole("row")
        .filter({ hasText: BLOCK_CODE })
        .getByRole("cell")
        .nth(averageColumn)
        .getByRole("link", { name: String(LAB_COUNT), exact: true });
      await metric.focus();
      await expect(metric).toBeFocused();
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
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
          const screenshot = new URL(
            `../../docs/screenshots/38-w53-${theme}-${String(width)}.png`,
            import.meta.url,
          );
          await page.screenshot({ path: fileURLToPath(screenshot), fullPage: true });
        }
      }
      await page.setViewportSize({ width: 320, height: 900 });
      await expectNoAxeViolations(page);
      await expectExpandedTextReflow(page);
    });
  }
}
