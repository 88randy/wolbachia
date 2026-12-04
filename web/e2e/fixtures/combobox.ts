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
  await combobox.click();
  await page.getByRole("option", { name: option }).click();
  await expect(combobox).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("option")).toHaveCount(0);
}
