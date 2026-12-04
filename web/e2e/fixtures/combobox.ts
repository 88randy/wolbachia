import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Opens the app's `Combobox` (a button with role combobox, not a native select) and picks one
 * option. It waits for the popup to close, so the next combobox never sees the closing popup's
 * options (two options with the same name made strict mode fail under load).
 */
export async function chooseOption(
  page: Page,
  combobox: Locator,
  option: string | RegExp,
): Promise<void> {
  // Pin the trigger before opening: an open popup can add its own `combobox` (the search
  // input), so the caller's locator would resolve to two elements afterwards.
  const trigger = await combobox.elementHandle();
  await trigger.click();
  await page.getByRole("option", { name: option }).click();
  await expect.poll(() => trigger.getAttribute("aria-expanded")).toBe("false");
  await expect(page.getByRole("option")).toHaveCount(0);
  await trigger.dispose();
}
