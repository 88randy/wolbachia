import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { pinToday } from "../test/pin-today";
import { renderApp } from "../test/render-app";
import { makeMe } from "../test/fake-api";
import { centerStorageKey, writeCenter } from "../centers/center-selection";
import {
  assignment,
  assignmentApi,
  assignmentPage,
  W25_CENTER,
  W25_FROM,
  W25_QUADRANT,
  W25_TO,
} from "./w25-fixtures";

pinToday();

test("keyboard move asks for a destination before sending the assignment revision", async () => {
  const user = userEvent.setup();
  const api = assignmentApi();
  await renderApp({ path: "/scheduling/assignments", fetch: api.fetch });
  const trigger = await screen.findByRole("button", { name: /Mover.*Q-158/ });
  expect(await screen.findByText(/12 de 60/)).toBeDefined();
  trigger.focus();
  await user.keyboard("{Enter}");
  await screen.findByRole("dialog", { name: "Mover Q-158" });
  await user.keyboard("{Escape}");
  await waitFor(() => {
    expect(document.activeElement).toBe(trigger);
  });
  await user.keyboard("{Enter}");
  const dialog = await screen.findByRole("dialog", { name: "Mover Q-158" });
  expect(api.requests.filter((request) => request.method === "PUT")).toHaveLength(0);
  within(dialog).getByRole("combobox").focus();
  await user.keyboard("{Enter}");
  await screen.findByRole("option", { name: "Courier Two" });
  await user.keyboard("{Enter}");
  within(dialog).getByRole("button", { name: "Mover cuadrante" }).focus();
  await user.keyboard("{Enter}");
  await waitFor(() => {
    expect(api.requests.find((request) => request.method === "PUT")?.body).toEqual({
      quadrant_id: W25_QUADRANT,
      courier_id: W25_TO,
      expected_revision: 7,
    });
  });
  const destination = screen.getByRole("region", { name: "Courier Two" });
  await within(destination).findByText("Q-158");
  const currentTrigger = within(destination).getByRole("button", { name: /Mover.*Q-158/ });
  await waitFor(() => {
    expect(document.activeElement).toBe(currentTrigger);
  });
  expect(trigger.isConnected).toBe(false);
});

test("a retained Undo cannot write after changing the active center", async () => {
  const user = userEvent.setup();
  const api = assignmentApi();
  const app = await renderApp({ path: "/quadrants/assignments", fetch: api.fetch });
  await user.click(await screen.findByRole("button", { name: /Mover.*Q-158/ }));
  const dialog = await screen.findByRole("dialog", { name: "Mover Q-158" });
  await user.click(within(dialog).getByRole("combobox"));
  await user.click(screen.getByRole("option", { name: "Courier Two" }));
  await user.click(within(dialog).getByRole("button", { name: "Mover cuadrante" }));
  const undo = await screen.findByRole("button", { name: "Deshacer" });
  undo.focus();
  const oldTrigger = screen.getByRole("button", { name: /Mover.*Q-158/ });
  const preference = centerStorageKey(makeMe());
  act(() => {
    writeCenter(preference, W25_CENTER);
  });
  await waitFor(() => {
    expect(oldTrigger.isConnected).toBe(false);
  });
  await screen.findByText("Q-158");
  await user.click(undo);
  await waitFor(() => {
    expect(app.queryClient.isMutating()).toBe(0);
  });
  expect(api.requests.filter((request) => request.method === "PUT")).toHaveLength(1);
  app.unmount();
  act(() => {
    writeCenter(preference, "");
  });
});

test("assignment URL filters, order and page reach the server without truncating the board", async () => {
  const api = assignmentApi();
  api.setRoute("GET /api/v1/quadrant-assignments/", () =>
    Response.json(assignmentPage([assignment()], 51)),
  );
  const path = `/scheduling/assignments?week=2026-11-16&center=${W25_CENTER}&courier=${W25_FROM}&quadrant=${W25_QUADRANT}&code=Q-158&ordering=-load&page=2`;
  await renderApp({ path, fetch: api.fetch });
  await screen.findByText("Q-158");
  expect(await screen.findByText("Cuadrantes en esta página: 1")).toBeDefined();
  const request = api.requests.find((entry) =>
    entry.path.startsWith("/api/v1/quadrant-assignments/"),
  );
  const search = new URL(request?.path ?? "", "https://example.org").searchParams;
  expect(Object.fromEntries(search)).toEqual({
    center: W25_CENTER,
    courier: W25_FROM,
    quadrant: W25_QUADRANT,
    code: "Q-158",
    ordering: "-load",
    page: "2",
    page_size: "25",
  });
  expect(api.requests.some((entry) => entry.path.includes("week=2026-11-16"))).toBe(true);
});

test("read-only assignment cards hide movement controls", async () => {
  const api = assignmentApi({ canManage: false });
  await renderApp({ path: "/scheduling/assignments", fetch: api.fetch });
  await screen.findByText("Q-158");
  expect(screen.queryByRole("button", { name: /Mover.*Q-158/ })).toBeNull();
  expect(screen.queryByRole("combobox", { name: /Mover.*Q-158/ })).toBeNull();
});

test("unknown state blockers explain the next step and prevent drag or move", async () => {
  const api = assignmentApi({ row: assignment({ blockers: [{ code: "future_blocker" }] }) });
  await renderApp({ path: "/scheduling/assignments", fetch: api.fetch });
  const card = (await screen.findByText("Q-158")).closest("li");
  expect(card?.getAttribute("draggable")).toBe("false");
  expect(await screen.findByText(/Este cuadrante está bloqueado/)).toBeDefined();
  expect(
    screen.getByRole("button", { name: /Mover.*Q-158/ }).getAttribute("disabled"),
  ).not.toBeNull();
});
