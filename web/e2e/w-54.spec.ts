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
  PREVALENCE_CENTER,
  PREVALENCE_CLOCK,
  PREVALENCE_QUADRANT,
  SAMPLE_CODE,
  mockPrevalenceJourney,
} from "./w-54-api";

const WIDTHS = [1280, 1440];
const CAPTURE_HEIGHT = 1280;
const PREVALENCE_PATH = `/dashboards/prevalence?period=4w&center=${PREVALENCE_CENTER}&quadrant=${PREVALENCE_QUADRANT}`;

function luminance(color: string): number {
  const channels = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map((channel) => {
    const value = Number(channel) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return (channels[0] ?? 0) * 0.2126 + (channels[1] ?? 0) * 0.7152 + (channels[2] ?? 0) * 0.0722;
}

async function expectChartTextContrast(page: Page) {
  const colors = await page.locator(".recharts-cartesian-axis-tick-value").evaluateAll((ticks) =>
    ticks.map((tick) => ({
      foreground: getComputedStyle(tick).fill,
      background: getComputedStyle(tick.closest("section") ?? tick).backgroundColor,
    })),
  );
  expect(colors.length).toBeGreaterThan(0);
  for (const color of colors) {
    const values = [luminance(color.foreground), luminance(color.background)];
    const contrast = (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
    expect(contrast, JSON.stringify(color)).toBeGreaterThanOrEqual(4.5);
  }
}

async function openPrevalence(
  page: Page,
  theme: (typeof THEMES)[number] = "light",
  language: (typeof LANGUAGES)[number] = "en",
) {
  await rememberPreferences(page, theme, language);
  await page.clock.install({ time: new Date(PREVALENCE_CLOCK) });
  await mockPrevalenceJourney(page);
  await page.goto(PREVALENCE_PATH);
  await expect(
    page.getByRole("table", { name: messages[language]["analytics.w54.tableCaption"] }),
  ).toBeVisible();
}

test("W54 reaches the exact positive sample cohort and restores its dashboard filters", async ({
  page,
}) => {
  await openPrevalence(page);
  const table = page.getByRole("table", { name: messages.en["analytics.w54.tableCaption"] });
  const row = table.getByRole("row").filter({ hasText: "Epidemiological week 45 of 2026" });
  const positive = row.locator('a[href*="cohort_status=positive"]').first();
  const request = page.waitForRequest(
    (candidate) => new URL(candidate.url()).pathname === "/api/v1/wolbachia-samples/",
  );
  await positive.focus();
  await page.keyboard.press("Enter");
  const params = new URL((await request).url()).searchParams;
  expect(Object.fromEntries(params)).toMatchObject({
    dashboard: "prevalence",
    cohort_status: "positive",
    date_from: "2026-11-02",
    date_to: "2026-11-08",
    center: PREVALENCE_CENTER,
    quadrant: PREVALENCE_QUADRANT,
    page: "1",
    page_size: "25",
  });
  await expect(page).toHaveURL(/\/samples\/?\?/);
  const code = page.getByRole("button", { name: SAMPLE_CODE, exact: true });
  await expect(code).toBeVisible();
  await code.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(code).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(PREVALENCE_PATH);
  await expect(positive).toBeVisible();
});

for (const theme of THEMES) {
  for (const language of LANGUAGES) {
    test(`W54 keyboard table: ${theme}, ${language}, desktop and 320 px expanded text`, async ({
      page,
    }, testInfo) => {
      await openPrevalence(page, theme, language);
      const label = messages[language]["analytics.w54.tableCaption"];
      const region = page.getByRole("region", { name: label, exact: true });
      await region.focus();
      await expect(region).toBeFocused();
      await page.keyboard.press("Tab");
      const firstFigure = page.getByRole("table", { name: label }).getByRole("link").first();
      await expect(firstFigure).toBeFocused();
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoHorizontalScroll(page);
        await expectNoAxeViolations(page);
        await expectChartTextContrast(page);
      }
      if (language === "es-MX") {
        await page.setViewportSize({ width: 1440, height: CAPTURE_HEIGHT });
        await page.getByRole("main").evaluate((main) => {
          main.scrollTop = 0;
        });
        const filename = `169-w54-${theme}-1440.png`;
        const path =
          process.env["E2E_SCREENSHOTS"] === "1"
            ? fileURLToPath(new URL(`../../docs/screenshots/${filename}`, import.meta.url))
            : testInfo.outputPath(filename);
        await page.screenshot({ path, fullPage: true });
      }
      await page.setViewportSize({ width: 320, height: 900 });
      await expectNoAxeViolations(page);
      await expectExpandedTextReflow(page);
    });
  }
}
