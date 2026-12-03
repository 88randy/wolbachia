// Screenshots of the UI kit golden screens against a running `vite preview` and a local API.
// Usage (repo root): UI_KIT_USER=demo-supervisor UI_KIT_PASSWORD=... \
//   node web/scripts/ui-kit-screens.mjs http://127.0.0.1:5190 docs/ui-kit/screens [name=/path ...]
// A name ending in "-full" uses a tall window; one ending in "-palette" opens Ctrl+K; one ending
// in "-en" is shot in English (the rest in es-MX); one ending in "-open" first clicks the button
// named UI_KIT_OPEN (e.g. "Nueva exportación"), or the name after "@@" in its path
// (`w45-suspend-open=/releases/permits/P-1@@Suspender ahora`).
// one ending in "-scan" opens scan mode (the scan button) and types UI_KIT_SCAN_QUERY.
// When the mocks answer GET /api/v1/me/ the session is mocked too and nobody signs in.
// The password only comes from the environment; it is never written or logged.
// UI_KIT_MOCKS=<file.json> answers GET requests whose path is a key of that file with its value
// (synthetic data for screens the local database cannot show, e.g. a portal that is turned off).
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const [base = "http://127.0.0.1:5190", outDir = "docs/ui-kit/screens", ...pairs] =
  process.argv.slice(2);
const WIDTHS = [1440, 1024];
const THEMES = ["light", "dark"];
const HEIGHT = 900;
// The shell scrolls inside its own frame, so a long page (name ending in "-full") gets a tall window.
const TALL_HEIGHT = 2600;

async function signIn(page) {
  if (mocks["/api/v1/me/"] !== undefined) return;
  await page.goto(`${base}/`);
  await page.getByLabel("Usuario").fill(process.env.UI_KIT_USER ?? "");
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.UI_KIT_PASSWORD ?? "");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 20_000 });
}

async function shoot(context, { name, path, open, width, theme }) {
  const page = await context.newPage();
  if (name.endsWith("-en"))
    await page.addInitScript(() => window.localStorage.setItem("wolbachia.language", "en"));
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
  // "-scan" screens open scan mode and type a code (UI_KIT_SCAN_QUERY).
  if (name.endsWith("-scan")) {
    await page.getByRole("button", { name: "Escanea o escribe un código" }).click();
    await page.keyboard.type(process.env.UI_KIT_SCAN_QUERY ?? "JOR-02");
    await page.waitForTimeout(1500);
  }
  // "-open" screens click the button named UI_KIT_OPEN first (a side-panel form, a popover).
  if (name.endsWith("-open")) {
    await page
      .getByRole("button", { name: open ?? process.env.UI_KIT_OPEN ?? "" })
      .first()
      .click();
    await page.waitForTimeout(800);
  }
  await page.screenshot({ path: `${outDir}/${name}-${String(width)}-${theme}.png` });
  await page.close();
}

const screens = pairs.map((pair) => {
  const cut = pair.indexOf("=");
  const [path, open] = pair.slice(cut + 1).split("@@");
  return { name: pair.slice(0, cut), path, open };
});
const mocks = process.env.UI_KIT_MOCKS
  ? JSON.parse(await readFile(process.env.UI_KIT_MOCKS, "utf8"))
  : {};

async function mockApi(context) {
  await context.route("**/api/v1/**", (route) => {
    const { pathname } = new URL(route.request().url());
    const body = route.request().method() === "GET" ? mocks[pathname] : undefined;
    // The server attests every answer (X-Session-Identity); a mocked session must too.
    return body === undefined
      ? route.fallback()
      : route.fulfill({ json: body, headers: { "X-Session-Identity": "ui-kit-mock" } });
  });
}

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch();
for (const theme of THEMES) {
  const context = await browser.newContext({ colorScheme: theme });
  await context.addInitScript((value) => {
    window.localStorage.setItem("wolbachia.theme", value);
    window.localStorage.setItem("wolbachia.language", "es-MX");
  }, theme);
  await mockApi(context);
  const page = await context.newPage();
  await signIn(page);
  await page.close();
  const shots = screens.flatMap((screen) => WIDTHS.map((width) => ({ ...screen, width, theme })));
  for (const shot of shots) await shoot(context, shot);
  await context.close();
}
await browser.close();
