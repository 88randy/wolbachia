import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import {
  THEMES,
  LANGUAGES,
  rememberPreferences,
  animationsSettled,
  expectNoAxeViolations,
  expectNoHorizontalScroll,
} from "./fixtures/a11y";
import { mockApi } from "./fixtures/mock-api";
import { makeMe } from "../src/test/fake-api";
import { ID, PROOF, event, incident } from "../src/test/incident-fixtures";
const MOBILE_WIDTH = 320;
const MOBILE_HEIGHT = 800;
const DESKTOP_WIDTH = 1280;
const DESKTOP_HEIGHT = 1800;

async function mockIncidentWorkspace(
  page: Page,
  theme: (typeof THEMES)[number],
  language: (typeof LANGUAGES)[number],
): Promise<void> {
  const record = incident({
    action_permissions: {
      comment: true,
      reassign: false,
      change_severity: false,
      close: true,
      void: false,
    },
    evidence: [
      {
        id: PROOF,
        is_readable: true,
        is_verified: true,
        verified_at: event.created_at,
        content_type: "image/png",
        size_bytes: 20,
      },
    ],
  });
  await rememberPreferences(page, theme, language);
  await mockApi(page, {
    me: makeMe({
      permissions: ["incident.read", "incident.create", "incident.close", "field.upload"],
      scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "all", ids: [] } },
    }),
  });
  await page.route("**/api/v1/incident-types/**", (route) =>
    route.fulfill({ json: { count: 0, next: null, previous: null, results: [] } }),
  );
  await page.route("**/api/v1/incidents/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === `/api/v1/incidents/${ID}/`) return route.fulfill({ json: record });
    const results = path.endsWith("/context-options/") ? [] : [record];
    return route.fulfill({
      json: { count: results.length, next: null, previous: null, results },
    });
  });
}
for (const theme of THEMES) {
  for (const language of LANGUAGES) {
    test(`W6/W7 accessible journey: ${theme}, ${language}`, async ({ page }, testInfo) => {
      await mockIncidentWorkspace(page, theme, language);
      await page.setViewportSize({ width: MOBILE_WIDTH, height: MOBILE_HEIGHT });
      await page.goto("/incidents");
      await expect(page.getByRole("link", { name: "I-0033", exact: true })).toBeVisible();
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page);
      await page.setViewportSize({ width: DESKTOP_WIDTH, height: DESKTOP_HEIGHT });
      await page.screenshot({ path: testInfo.outputPath("W6.png"), fullPage: true });
      await page.setViewportSize({ width: MOBILE_WIDTH, height: MOBILE_HEIGHT });
      await page.getByRole("link", { name: "I-0033", exact: true }).focus();
      await page.keyboard.press("Enter");
      // The title is the incident type; the human code sits above it and in the breadcrumb.
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page).toHaveURL(/\/incidents\/I-0033$/);
      await expect(
        page.locator('[aria-current="page"]').filter({ hasText: "I-0033" }),
      ).toBeVisible();
      await expect(page.getByText("Original report", { exact: true })).toBeVisible();
      await expect(page.getByText("Escalation audit", { exact: true })).toBeVisible();
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page);
      const closeLabel = language === "es-MX" ? "Cerrar incidente" : "Close incident";
      await page
        .getByRole("textbox", {
          name: language === "es-MX" ? "Motivo de cierre" : "Closing reason",
        })
        .fill("Resolved with verified evidence");
      const close = page.getByRole("button", { name: closeLabel, exact: true });
      await close.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole("button", {
          name: language === "es-MX" ? "Cancelar" : "Cancel",
          exact: true,
        }),
      ).toBeFocused();
      // Dialog appearance fades opacity; measure its settled foreground/background contrast.
      await expect(dialog).toHaveCSS("opacity", "1");
      await expectNoAxeViolations(page);
      await page.keyboard.press("Escape");
      await expect(close).toBeFocused();
      await page.setViewportSize({ width: DESKTOP_WIDTH, height: DESKTOP_HEIGHT });
      await page.getByRole("main").evaluate((main) => {
        main.scrollTop = 0;
      });
      await page.screenshot({ path: testInfo.outputPath("W7.png"), fullPage: true });
      await page.setViewportSize({ width: MOBILE_WIDTH, height: MOBILE_HEIGHT });
      await page.getByRole("main").evaluate((main) => {
        const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node.textContent ?? "";
          if (text.trim())
            node.textContent = `${text}${text.slice(0, Math.ceil(text.length * 0.3))}`;
        }
      });
      await expectNoHorizontalScroll(page);
    });

    test(`W7 close confirmation is audited only after its fade ends: ${theme}, ${language}`, async ({
      page,
    }) => {
      await mockIncidentWorkspace(page, theme, language);
      await page.goto("/incidents/I-0033");
      await page
        .getByRole("textbox", {
          name: language === "es-MX" ? "Motivo de cierre" : "Closing reason",
        })
        .fill("Resolved with verified evidence");
      // Hold every CSS animation paused at its start, so the dialog fade is frozen at a known progress.
      // A constructed stylesheet goes through the CSSOM, so the container CSP (style-src 'self') allows it.
      await page.evaluate(() => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(
          "*, ::before, ::after { animation-duration: 600s !important; animation-play-state: paused !important; }",
        );
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      });
      await page
        .getByRole("button", {
          name: language === "es-MX" ? "Cerrar incidente" : "Close incident",
          exact: true,
        })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await page.evaluate(() => {
        document.getAnimations().forEach((animation) => {
          animation.currentTime = 240_000;
        });
      });
      // 40% faded: the colors axe measures are blended with the backdrop, which is the #328 failure
      // (e.g. #b84c52 on #e4d7d8, 3.57:1, on the close button in light).
      await expect(dialog).not.toHaveCSS("opacity", "1");
      const midFade = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
      expect(midFade.violations.map((violation) => violation.id)).toEqual(["color-contrast"]);
      expect(await page.evaluate(animationsSettled)).toBe(false);
      await page.evaluate(() => {
        document.getAnimations().forEach((animation) => {
          // finish() throws on infinite animations (skeleton, spinner).
          if (animation.effect?.getComputedTiming().iterations !== Infinity) animation.finish();
        });
      });
      await expect(dialog).toHaveCSS("opacity", "1");
      expect(await page.evaluate(animationsSettled)).toBe(true);
      await expectNoAxeViolations(page);
    });
  }
}
