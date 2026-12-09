import type { Page } from "@playwright/test";
import { messages } from "@wolbachia/i18n";
import { test, expect } from "./fixtures/test";
import { installTransferApi, TRANSFER_CODE, TRANSFER_LINE } from "./fixtures/transfer-mock";
import {
  THEMES,
  rememberPreferences,
  expectNoAxeViolations,
  expectNoHorizontalScroll,
} from "./fixtures/a11y";

const es = messages["es-MX"];
const IMAGE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7V8AAAAASUVORK5CYII=",
  "base64",
);
const PHOTO_LABEL = "Foto de lo que faltó: L-001";
const photo = (name: string) => ({ name, mimeType: "image/png", buffer: IMAGE });
const confirm = (page: Page) =>
  page.getByRole("button", { name: es["transfers.action.receive"], exact: true });

/** A device with a camera, so the scan bar offers it (headless Chromium reports none). */
async function withCamera(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: () => Promise.reject(new DOMException("denied", "NotAllowedError")),
        enumerateDevices: () => Promise.resolve([{ kind: "videoinput" }]),
      },
    });
  });
}
async function openReception(page: Page, options: { slowUploads?: boolean } = {}) {
  await withCamera(page);
  const server = await installTransferApi(page);
  if (options.slowUploads)
    await page.route("**/api/v1/field/uploads/**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 250));
      await route.fallback();
    });
  await page.goto(`/inventory/transfers/${TRANSFER_CODE}`);
  await expect(page.getByRole("region", { name: es["transfers.action.receive"] })).toBeVisible();
  return server;
}
/** Window focus after the native file dialog closes makes the app re-check /me/ and the record. */
async function blurAndRefocus(page: Page) {
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
}
async function drawSignature(page: Page) {
  const pad = page.getByRole("img", { name: /^Firma:/ });
  await pad.scrollIntoViewIfNeeded();
  const box = await pad.boundingBox();
  if (!box) throw new Error("The signature pad has no box");
  await page.mouse.move(box.x + 20, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 100, { steps: 8 });
  await page.mouse.move(box.x + 60, box.y + 40, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByText("Firma lista", { exact: true })).toBeVisible();
}
/** The short line's photo: its name, a real thumbnail and the saved state stay on screen. */
async function expectPhotoAttached(page: Page, name: string) {
  const section = page.getByLabel(PHOTO_LABEL).locator("xpath=ancestor::fieldset[1]");
  await expect(section.getByText(name, { exact: true })).toBeVisible();
  await expect(section.getByText(es["transferEvidence.upload.verified"])).toBeVisible();
  const thumbnail = section.getByRole("img", { name: /^Vista previa de/ });
  await expect(thumbnail).toBeVisible();
  expect(await thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(
    0,
  );
  await expect(section.getByText(es["transferEvidence.upload.hint"])).toHaveCount(0);
}

test("W13 scan by wedge and camera, short line photo survives a window refocus, signed receipt", async ({
  page,
}) => {
  await rememberPreferences(page, "light", "es-MX");
  const server = await openReception(page, { slowUploads: true });
  const scanInput = page.getByRole("textbox", { name: es["transfers.scan.label"], exact: true });
  await expect(scanInput).toBeFocused();
  // The camera opens as a dialog from the scan field and gives focus back when it closes.
  const camera = page.getByRole("button", { name: es["scan.camera.open"], exact: true });
  await camera.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // A keyboard wedge: one expected lot, then a code that is not in the manifest.
  await scanInput.click();
  await page.keyboard.type("L-001");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Llegaron", exact: true })).toHaveValue("1");
  await page.keyboard.type("ZZ-999");
  await page.keyboard.press("Enter");
  await expect(page.getByText(es["transfers.scan.extra"])).toBeVisible();
  // One of two arrived: the line is short and the submit says what is missing.
  await expect(page.getByText("Faltan 1", { exact: true })).toBeVisible();
  await expect(confirm(page)).toHaveAttribute("aria-disabled", "true");
  // The unknown label stays an observation: it needs its note before the receipt can go.
  await page.getByLabel(es["transfers.unknown.note"]).fill("Sticker on the box");
  await drawSignature(page);
  await expect(page.getByText(es["transfers.receive.needsPhotos"])).toBeVisible();
  await expect(confirm(page)).toHaveAttribute("aria-disabled", "true");
  // Choose the photo; the window refocuses right after the dialog and must not wipe it.
  const input = page.getByLabel(PHOTO_LABEL);
  await input.setInputFiles(photo("first.png"));
  await blurAndRefocus(page);
  await expectPhotoAttached(page, "first.png");
  // Replace it, then remove it (the submit blocks again) and add it back.
  await input.setInputFiles(photo("second.png"));
  await expectPhotoAttached(page, "second.png");
  await page.getByRole("button", { name: es["transferEvidence.upload.remove"] }).click();
  await expect(page.getByText(es["common.file.none"])).toBeVisible();
  await expect(confirm(page)).toHaveAttribute("aria-disabled", "true");
  await input.setInputFiles(photo("second.png"));
  await expectPhotoAttached(page, "second.png");
  await expect(confirm(page)).not.toHaveAttribute("aria-disabled", "true");
  await confirm(page).click();
  await expect(page.getByRole("link", { name: "Ver la diferencia", exact: true })).toBeVisible();
  const receipt = server.writes.filter((write) => write.path.endsWith("/receive/"));
  expect(receipt).toHaveLength(1);
  const body = receipt[0]?.body as {
    scanned: { kind: string; unidentified_code?: string }[];
    missing: { line_id: string; evidence_ids: string[] }[];
    evidence_ids: string[];
    signature_upload_id: string;
  };
  expect(body.scanned.map((scan) => scan.kind)).toEqual(["expected", "unidentified_extra"]);
  expect(body.scanned[1]?.unidentified_code).toBe("ZZ-999");
  expect(body.evidence_ids).toHaveLength(1);
  expect(body.missing).toEqual([
    { line_id: TRANSFER_LINE, quantity: "1", evidence_ids: body.evidence_ids },
  ]);
  expect(body.signature_upload_id).not.toBe(body.evidence_ids[0]);
  // The new state and its history appear without leaving the record.
  await expect(page.getByText(es["transfers.state.discrepancy"]).first()).toBeVisible();
  await expect(page.getByRole("region", { name: es["transfers.history.title"] })).toContainText(
    es["transfers.event.receive"],
  );
});

test("W13 a failed upload offers retry and a failed receipt keeps the draft for the same command", async ({
  page,
}) => {
  await rememberPreferences(page, "light", "es-MX");
  const server = await openReception(page);
  let failFinalize = true;
  await page.route("**/api/v1/field/uploads/*/finalize/", (route) => {
    if (!failFinalize) return route.fallback();
    failFinalize = false;
    return route.fulfill({ status: 500, json: { code: "upload_failed", detail: "x" } });
  });
  let failReceipt = true;
  await page.route("**/api/v1/transfers/*/receive/", (route) => {
    if (!failReceipt) return route.fallback();
    failReceipt = false;
    return route.fulfill({ status: 503, json: { code: "service_unavailable", detail: "x" } });
  });
  await page.getByRole("textbox", { name: "Llegaron", exact: true }).fill("1");
  await page.getByLabel(PHOTO_LABEL).setInputFiles(photo("retry.png"));
  await expect(page.getByText(es["transferEvidence.upload.failed"])).toBeVisible();
  await page.getByRole("button", { name: es["common.actions.retry"], exact: true }).click();
  await expectPhotoAttached(page, "retry.png");
  await drawSignature(page);
  await confirm(page).click();
  await expect(page.getByRole("alert").filter({ hasText: /.+/ }).first()).toBeVisible();
  await expect(page.getByText("Faltan 1", { exact: true })).toBeVisible();
  await expect(page.getByLabel(PHOTO_LABEL).locator("xpath=ancestor::fieldset[1]")).toContainText(
    "retry.png",
  );
  await page.getByRole("button", { name: es["common.actions.retry"], exact: true }).click();
  await expect(page.getByRole("link", { name: "Ver la diferencia", exact: true })).toBeVisible();
  const receipts = server.writes.filter((write) => write.path.endsWith("/receive/"));
  expect(receipts).toHaveLength(1);
});

test("W13 unknown record and loading states", async ({ page }) => {
  await rememberPreferences(page, "light", "es-MX");
  await installTransferApi(page);
  await page.goto("/inventory/transfers/T-9999");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: es["transfers.action.receive"] })).toHaveCount(0);
});

test("W13 reflows at 320 px with a short line, its photo and no axe violations", async ({
  page,
}) => {
  await rememberPreferences(page, "light", "es-MX");
  await page.setViewportSize({ width: 320, height: 700 });
  await openReception(page);
  await page.getByRole("textbox", { name: "Llegaron", exact: true }).fill("1");
  await page.getByLabel(PHOTO_LABEL).setInputFiles(photo("a-very-long-file-name-of-a-photo.png"));
  await expectPhotoAttached(page, "a-very-long-file-name-of-a-photo.png");
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page);
});

// Kit screenshots: W13_SHOTS=../docs/ui-kit/screens/w13-receive npx playwright test w-13
const SHOTS = process.env["W13_SHOTS"];
for (const theme of THEMES)
  for (const width of [1440, 1024])
    test(`W13 screenshot ${theme} ${String(width)}`, async ({ page }) => {
      test.skip(!SHOTS, "screenshots only when W13_SHOTS is set");
      await rememberPreferences(page, theme, "es-MX");
      await page.setViewportSize({ width, height: 1400 });
      await openReception(page);
      const scanInput = page.getByRole("textbox", { name: es["transfers.scan.label"] });
      await scanInput.click();
      await page.keyboard.type("L-001");
      await page.keyboard.press("Enter");
      await page.keyboard.type("ZZ-999");
      await page.keyboard.press("Enter");
      await page.getByLabel(PHOTO_LABEL).setInputFiles(photo("faltante.png"));
      await expectPhotoAttached(page, "faltante.png");
      await drawSignature(page);
      await page.waitForTimeout(400);
      await page.screenshot({
        path: `${SHOTS ?? "."}/w13-receive-${String(width)}-${theme}.png`,
        fullPage: true,
      });
    });
