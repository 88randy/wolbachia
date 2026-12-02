import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { incident } from "../test/incident-fixtures";
import { createFakeApi, makeMe } from "../test/fake-api";
import { renderApp } from "../test/render-app";

const page = (results = [incident()]) =>
  Response.json({ count: results.length, next: null, previous: null, results });

async function open(path: string) {
  const me = makeMe({
    permissions: ["incident.read"],
    scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "all", ids: [] } },
  });
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(me),
    "GET /api/v1/incident-types/": page([]),
    "GET /api/v1/incidents/context-options/": page([]),
    "GET /api/v1/incidents/": () => page(),
  });
  return renderApp({ path, fetch: api.fetch });
}

test("a row click opens the W6 quick view in the URL and Escape closes it", async () => {
  const app = await open("/incidents");
  const user = userEvent.setup();
  await user.click(await screen.findByRole("link", { name: /Vista rápida I-0033/ }));
  const panel = await screen.findByRole("dialog", { name: "I-0033" });
  expect(app.router.state.location.search).toMatchObject({ peek: "I-0033" });
  expect(within(panel).getByText("Tipo")).toBeDefined();
  expect(within(panel).getByRole("link", { name: "Abrir registro" })).toBeDefined();
  expect(document.activeElement).toBe(panel);
  await user.keyboard("{Escape}");
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(app.router.state.location.search).not.toHaveProperty("peek");
});

test("a shared quick-view link to a record outside the page says so instead of guessing", async () => {
  await open("/incidents?peek=I-9999");
  const panel = await screen.findByRole("dialog", { name: "I-9999" });
  expect(await within(panel).findByText(/no está en la página actual/)).toBeDefined();
});
