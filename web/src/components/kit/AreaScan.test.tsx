import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { createFakeApi, makeMe } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";

function api(groups: readonly unknown[]) {
  return createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions: ["home.read", "review_item.read"] })),
    "GET /api/v1/review-items/": Response.json({
      count: 0,
      next: null,
      previous: null,
      results: [],
    }),
    "GET /api/v1/search/": Response.json({ q: "x", groups }),
  });
}

async function openScan(groups: readonly unknown[]) {
  const app = await renderApp({ path: "/operations", fetch: api(groups).fetch });
  const button = await screen.findByRole("button", { name: "Escanea o escribe un código" });
  await userEvent.click(button);
  const field = await screen.findByRole("textbox", { name: "Escanea o escribe un código" });
  return { app, button, field };
}

test("scan mode: a code and Enter opens the record, with no navigation list", async () => {
  const hit = { type: "shift", code: "JOR-0273", id: "s1", is_voided: false };
  const { app, field } = await openScan([{ type: "shift", count: 1, hits: [hit] }]);
  expect(document.activeElement).toBe(field);
  expect(screen.getByText("Escanea con el lector o la cámara, o escribe el código")).toBeDefined();
  expect(screen.queryByRole("combobox")).toBeNull();
  await userEvent.type(field, "JOR-0273");
  const match = await screen.findByRole("link", { name: /^JOR-0273/ });
  expect(within(match.closest("ul") as HTMLElement).getAllByRole("link")).toHaveLength(1);
  await userEvent.keyboard("{Enter}");
  await waitFor(() => {
    expect(app.router.state.location.pathname).toBe("/operations/shifts/JOR-0273");
  });
});

test("scan mode: a code that is not found says so and keeps the text", async () => {
  const { app, field } = await openScan([]);
  await userEvent.type(field, "ZZ-9999{Enter}");
  expect(await screen.findByText(/No encontramos ese código/)).toBeDefined();
  expect((field as HTMLInputElement).value).toBe("ZZ-9999");
  expect(app.router.state.location.pathname).toBe("/operations");
});

test("scan mode: a prefix match is listed but a scan never opens it", async () => {
  const longer = { type: "bag", code: "B-120", id: "b1", is_voided: false };
  const { app, field } = await openScan([{ type: "bag", count: 1, hits: [longer] }]);
  await userEvent.type(field, "B-12");
  expect(await screen.findByRole("link", { name: /^B-120/ })).toBeDefined();
  await userEvent.keyboard("{Enter}");
  expect(await screen.findByText(/No encontramos ese código/)).toBeDefined();
  expect(app.router.state.location.pathname).toBe("/operations");
});

test("scan mode: Esc closes it and returns focus to the button", async () => {
  const { button } = await openScan([]);
  await userEvent.keyboard("{Escape}");
  await waitFor(() => {
    expect(screen.queryByRole("textbox", { name: "Escanea o escribe un código" })).toBeNull();
  });
  expect(document.activeElement).toBe(button);
});
