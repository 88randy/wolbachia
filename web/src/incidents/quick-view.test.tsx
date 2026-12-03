import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { incident } from "../test/incident-fixtures";
import { createFakeApi, makeMe } from "../test/fake-api";
import { renderApp } from "../test/render-app";

const SECOND = incident({ id: "00000000-0000-4000-8000-000000000034", code: "I-0034" });

const page = (results = [incident(), SECOND]) =>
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

test("the W6 quick view lives in the URL, follows the selected row and closes with Escape", async () => {
  const app = await open("/incidents");
  const user = userEvent.setup();
  await user.click(await screen.findByRole("link", { name: /Vista rápida I-0033/ }));
  const panel = await screen.findByRole("dialog", { name: "I-0033" });
  expect(app.router.state.location.search).toMatchObject({ peek: "I-0033" });
  expect(within(panel).getByText("Tipo")).toBeDefined();
  expect(within(panel).getByRole("link", { name: "Abrir registro" })).toBeDefined();
  // Non-modal: the list stays usable, and another row only changes the panel.
  await user.click(screen.getByRole("link", { name: /Vista rápida I-0034/ }));
  expect(await screen.findByRole("dialog", { name: "I-0034" })).toBeDefined();
  expect(app.router.state.location.search).toMatchObject({ peek: "I-0034" });
  await user.keyboard("{Escape}");
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(app.router.state.location.search).not.toHaveProperty("peek");
  // Esc steps back over the entries the panel pushed: Back afterwards leaves the list.
  expect(app.router.history.location.state.__TSR_index).toBe(0);
});

test("the browser Back closes the quick view before leaving the list", async () => {
  const app = await open("/incidents");
  const user = userEvent.setup();
  await user.click(await screen.findByRole("link", { name: /Vista rápida I-0033/ }));
  await screen.findByRole("dialog", { name: "I-0033" });
  act(() => {
    app.router.history.back();
  });
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(app.router.state.location.pathname).toBe("/incidents");
});

test("a shared quick-view link to a record outside the page says so instead of guessing", async () => {
  await open("/incidents?peek=I-9999");
  const panel = await screen.findByRole("dialog", { name: "I-9999" });
  expect(await within(panel).findByText(/no está en la página actual/)).toBeDefined();
});
