// Screenshots of the UI kit golden screens against a running `vite preview` and a local API.
// Usage (repo root): UI_KIT_USER=demo-supervisor UI_KIT_PASSWORD=... \
//   node web/scripts/ui-kit-screens.mjs http://127.0.0.1:5190 docs/ui-kit/screens [name=/path ...]
// A name ending in "-full" uses a tall window; "-palette" opens Ctrl+K; "-sheet" clicks UI_KIT_OPEN_BUTTON.
// The password only comes from the environment; it is never written or logged.
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const [base = "http://127.0.0.1:5190", outDir = "docs/ui-kit/screens", ...pairs] =
  process.argv.slice(2);
const WIDTHS = [1440, 1024];
const THEMES = ["light", "dark"];
const HEIGHT = 900;
// The shell scrolls inside its own frame, so a long page (name ending in "-full") gets a tall window.
const TALL_HEIGHT = 2600;

async function signIn(page) {
  await page.goto(`${base}/`);
  await page.getByLabel("Usuario").fill(process.env.UI_KIT_USER ?? "");
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.UI_KIT_PASSWORD ?? "");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 20_000 });
}

async function shoot(context, { name, path, width, theme }) {
  const page = await context.newPage();
  await page.setViewportSize({ width, height: name.endsWith("-full") ? TALL_HEIGHT : HEIGHT });
  await page.goto(`${base}${path}`);
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.waitForTimeout(1500);
  // "-palette" screens open the Ctrl+K palette and search a code (UI_KIT_PALETTE_QUERY).
  if (name.endsWith("-palette")) {
    await page.keyboard.press("Control+k");
    await page.keyboard.type(process.env.UI_KIT_PALETTE_QUERY ?? "I-00000");
    await page.waitForTimeout(1500);
  }
  // "-sheet" screens click the button named UI_KIT_OPEN_BUTTON (e.g. a side-sheet form trigger).
  if (name.endsWith("-sheet")) {
    await page
      .getByRole("button", { name: process.env.UI_KIT_OPEN_BUTTON ?? "" })
      .first()
      .click();
    await page.waitForTimeout(1000);
  }
  await page.screenshot({ path: `${outDir}/${name}-${String(width)}-${theme}.png` });
  await page.close();
}

const screens = pairs.map((pair) => {
  const cut = pair.indexOf("=");
  return { name: pair.slice(0, cut), path: pair.slice(cut + 1) };
});
await mkdir(outDir, { recursive: true });
const browser = await chromium.launch();
for (const theme of THEMES) {
  const context = await browser.newContext({ colorScheme: theme });
  await context.addInitScript((value) => {
    window.localStorage.setItem("wolbachia.theme", value);
    window.localStorage.setItem("wolbachia.language", "es-MX");
  }, theme);
  const page = await context.newPage();
  await signIn(page);
  await page.close();
  const shots = screens.flatMap((screen) => WIDTHS.map((width) => ({ ...screen, width, theme })));
  for (const shot of shots) await shoot(context, shot);
  await context.close();
}
await browser.close();
