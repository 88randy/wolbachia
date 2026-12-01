import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
export const THEMES = ["light", "dark"] as const;
export const LANGUAGES = ["es-MX", "en"] as const;
const THEME_KEY = "wolbachia.theme";
const LANGUAGE_KEY = "wolbachia.language";

/** Sets the stored theme and language before the first load, like a returning user. */
export async function rememberPreferences(
  page: Page,
  theme: (typeof THEMES)[number],
  language: (typeof LANGUAGES)[number],
): Promise<void> {
  await page.addInitScript(
    ([themeKey, themeValue, languageKey, languageValue]) => {
      window.localStorage.setItem(themeKey as string, themeValue as string);
      window.localStorage.setItem(languageKey as string, languageValue as string);
    },
    [THEME_KEY, theme, LANGUAGE_KEY, language],
  );
}

/**
 * True when no finite animation is pending, running or paused. Infinite ones (skeleton, spinner)
 * never settle and do not change the final colors. Runs in the page, so it must stay self-contained.
 */
export const animationsSettled = (): boolean =>
  document
    .getAnimations()
    .every(
      (animation) =>
        animation.effect?.getComputedTiming().iterations === Infinity ||
        animation.playState === "finished" ||
        animation.playState === "idle",
    );

/** axe against WCAG 2.0, 2.1 and 2.2 level A and AA. */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  // Sample final rendered colors, not intermediate dialog/backdrop opacity.
  await page.waitForFunction(animationsSettled);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations).toEqual([]);
}

export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

/** Lengthens every text of `main` and of the dialogs by 30 % and checks nothing overflows (WCAG 1.4.10). */
export async function expectExpandedTextReflow(page: Page): Promise<void> {
  await expectNoHorizontalScroll(page);
  await page.locator('main, [role="dialog"]').evaluateAll((surfaces) => {
    surfaces.forEach((surface) => {
      const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? "";
        if (text.trim()) node.textContent = `${text}${text.slice(0, Math.ceil(text.length * 0.3))}`;
      }
    });
  });
  await expectNoHorizontalScroll(page);
  const sheet = page.getByRole("dialog");
  if (await sheet.isVisible()) {
    expect(await sheet.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  }
}
