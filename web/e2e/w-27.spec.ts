import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { messages } from "@wolbachia/i18n";
import { expect, test } from "./fixtures/test";
import {
  LANGUAGES,
  THEMES,
  expectExpandedTextReflow,
  expectNoAxeViolations,
  rememberPreferences,
} from "./fixtures/a11y";
import { chooseOption } from "./fixtures/combobox";
import { interceptSyntheticTiles } from "./fixtures/map-runtime";
import { mockPermitJourney, PDF_BYTES, PERMIT_CODE, QUADRANT_CODE } from "./w-27-api";

const PHONE = { width: 320, height: 800 };
const SUSPEND_REASON = "The authority asked to pause this permit";
const WRITTEN = { number: "015/2026", authority: "Secretaría de Salud" };

type Language = (typeof LANGUAGES)[number];

async function open(
  page: Page,
  baseURL: string | undefined,
  { language, theme = "light" }: { language: Language; theme?: (typeof THEMES)[number] },
) {
  if (!baseURL) throw new Error("The permit journey needs the configured baseURL.");
  await rememberPreferences(page, theme, language);
  const server = await mockPermitJourney(page);
  await interceptSyntheticTiles(page, new URL(baseURL).origin);
  return { server, copy: messages[language] };
}

/** Picks the PDF in the dialog, uploads it and waits for the verified notice. */
async function uploadDocument(dialog: Locator, copy: (typeof messages)[Language]) {
  await dialog
    .getByLabel(copy["permitDocument.file.label"])
    .setInputFiles({ name: "permit.pdf", mimeType: "application/pdf", buffer: PDF_BYTES });
  await dialog.getByRole("button", { name: copy["permitDocument.file.upload"] }).click();
  await expect(dialog.getByText(copy["permits.form.documentUploaded"])).toBeVisible();
}

function zoneMap(page: Page, copy: (typeof messages)[Language]) {
  return page
    .getByRole("region", { name: copy["permits.zone.viewLabel"], exact: true })
    .and(page.locator("canvas"));
}

for (const language of LANGUAGES) {
  test(`W44 create permit with a document and a zone from quadrants: ${language}`, async ({
    page,
    baseURL,
  }) => {
    const { server, copy } = await open(page, baseURL, { language });
    await page.goto("/releases/permits");
    await page.getByRole("button", { name: copy["permits.list.create"], exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(copy["permits.form.code"]).fill("P-015");
    await chooseOption(
      page,
      dialog.getByRole("combobox", { name: copy["permits.form.quadrant"] }),
      QUADRANT_CODE,
    );
    await chooseOption(
      page,
      dialog.getByRole("combobox", { name: copy["permits.form.type"] }),
      "STATE",
    );
    await dialog.getByLabel(copy["permits.form.number"]).fill(WRITTEN.number);
    await dialog.getByLabel(copy["permits.form.authority"]).fill(WRITTEN.authority);
    await uploadDocument(dialog, copy);
    await dialog.getByLabel(copy["permits.form.attestation"]).fill("Verified at the counter");
    await dialog.getByRole("button", { name: copy["permits.zone.modeQuadrants"] }).click();
    await dialog.getByRole("checkbox", { name: QUADRANT_CODE }).click();
    await dialog.getByLabel(copy["permits.form.validFrom"]).fill("2026-01-01T06:00");
    await dialog.getByLabel(copy["permits.form.validTo"]).fill("2027-12-31T06:00");
    await dialog.getByRole("button", { name: copy["permits.form.submitCreate"] }).click();
    await expect(dialog).toBeHidden();
    const create = server.writes.find((write) => write.path === "/api/v1/permits/");
    expect(create?.body).toMatchObject({
      code: "P-015",
      number: WRITTEN.number,
      authority: WRITTEN.authority,
      geometry: { type: "Polygon" },
    });
  });

  test(`W45 zone map, new version, document download and suspend: ${language}`, async ({
    page,
    baseURL,
  }) => {
    const { server, copy } = await open(page, baseURL, { language });
    await page.goto(`/releases/permits/${PERMIT_CODE}`);
    // The zone is a map at a glance and, always, the vertex table as its equivalent.
    await expect(zoneMap(page, copy)).toBeVisible();
    await expect(page.getByText(copy["permits.zone.legendSolid"])).toBeVisible();
    await expect(page.getByRole("table", { name: copy["permits.zone.caption"] })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.getByRole("button", { name: copy["permits.detail.newVersion"] }).click();
    const version = page.getByRole("dialog");
    await uploadDocument(version, copy);
    await version.getByLabel(copy["permits.form.attestation"]).fill("Re-verified at the counter");
    await version.getByRole("button", { name: copy["permits.form.submitVersion"] }).click();
    await expect(version).toBeHidden();
    expect(server.writes.find((write) => write.path.endsWith("/versions/"))?.body).toMatchObject({
      expected_revision: 1,
      number: "014/2026",
    });

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: copy["permits.document.download"] }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(`${PERMIT_CODE}-1.pdf`);
    expect(readFileSync(await file.path(), "utf8")).toContain("%PDF");

    await page.getByRole("button", { name: copy["permits.suspend.action"] }).click();
    const suspend = page.getByRole("dialog");
    await suspend.getByLabel(copy["permits.suspend.reason"]).fill(SUSPEND_REASON);
    await suspend.getByRole("button", { name: copy["permits.suspend.submit"] }).click();
    await expect(suspend).toBeHidden();
    expect(server.writes.find((write) => write.path.endsWith("/suspend/"))?.body).toEqual({
      reason: SUSPEND_REASON,
      expected_revision: 1,
    });
    // Blocked permit: same zone, dashed outline, and the legend says so in words.
    await expect(page.getByText(copy["permits.zone.legendDashed"])).toBeVisible();
    await expect(page.getByRole("button", { name: copy["permits.suspend.action"] })).toBeDisabled();
  });

  test(`W44 and W45 reflow at 320 px and with 30 % longer text: ${language}`, async ({
    page,
    baseURL,
  }) => {
    const { copy } = await open(page, baseURL, { language });
    await page.setViewportSize(PHONE);
    await page.goto(`/releases/permits/${PERMIT_CODE}`);
    await expect(zoneMap(page, copy)).toBeVisible();
    await expectExpandedTextReflow(page);
    await page.goto("/releases/permits");
    await page.getByRole("button", { name: copy["permits.list.create"], exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectExpandedTextReflow(page);
  });

  for (const theme of THEMES) {
    test(`W45 zone map, legend and table: ${theme}, ${language}`, async ({
      page,
      baseURL,
    }, testInfo) => {
      const { copy } = await open(page, baseURL, { language, theme });
      await page.goto(`/releases/permits/${PERMIT_CODE}`);
      await expect(zoneMap(page, copy)).toBeVisible();
      await expect(page.getByText(copy["permits.zone.legendLabel"])).toBeVisible();
      await expectNoAxeViolations(page);
      await page
        .getByRole("region", { name: copy["permits.zone.title"], exact: true })
        .screenshot({ path: testInfo.outputPath(`W45-${theme}-${language}.png`) });
    });
  }
}
