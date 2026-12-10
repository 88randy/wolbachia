import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { afterEach, beforeEach, expect, test } from "vitest";
import { centerStorageKey, writeCenter } from "../../centers/center-selection";
import { endSessionExpiry } from "../../session/session-events";
import { apiError, createFakeApi, makeMe, makeOrganization } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";

const SCOPE = {
  centers: { mode: "all" as const, ids: [] },
  quadrants: { mode: "all" as const, ids: [] },
};
const ORGANIZATION = { ...makeOrganization("norte", "Programa"), revision: 4 };

function open(permissions: string[], changeCurrency: () => Response) {
  const me = makeMe({ permissions, scope: SCOPE });
  const api = createFakeApi({
    "GET /api/v1/me/": () => Response.json(me),
    "GET /api/v1/centers/": () => Response.json({ results: [], count: 0 }),
    "GET /api/v1/organization/": () => Response.json(ORGANIZATION),
    "POST /api/v1/organization/currency/": changeCurrency,
  });
  writeCenter(centerStorageKey(me), "");
  return { api, user: userEvent.setup(), path: "/settings/organization" };
}

beforeEach(() => {
  endSessionExpiry();
  document.cookie = "csrftoken=test-csrf; path=/";
});
afterEach(() => {
  endSessionExpiry();
  document.cookie = "csrftoken=; Max-Age=0; path=/";
});

test("an admin changes the currency with a reason on the latest revision", async () => {
  const { api, user, path } = open(["organization.read", "organization.update"], () =>
    Response.json({ ...ORGANIZATION, currency: "USD", revision: 5 }),
  );
  const app = await renderApp({ path, fetch: api.fetch });
  const card = within(await screen.findByRole("region", { name: "Moneda" }));
  expect(card.getByText("MXN")).toBeDefined();
  await user.click(card.getByRole("button", { name: "Cambiar moneda" }));
  const dialog = within(await screen.findByRole("dialog"));
  await user.type(dialog.getByRole("textbox", { name: /Nueva moneda/ }), "usd");
  await user.type(dialog.getByRole("textbox", { name: /Motivo del cambio/ }), "Moved north");
  await user.click(dialog.getByRole("button", { name: "Cambiar moneda" }));
  await screen.findByText("Moneda cambiada");
  const post = api.requests.find((request) => request.path.endsWith("/organization/currency/"));
  expect(post?.body).toEqual({ expected_revision: 4, currency: "USD", reason: "Moved north" });
  expect(await axe(app.container)).toHaveNoViolations();
});

test("an unknown code is shown under the currency field and the draft stays", async () => {
  const { api, user, path } = open(["organization.read", "organization.update"], () =>
    apiError(400, "validation_error", { fields: { currency: [{ code: "invalid_currency" }] } }),
  );
  await renderApp({ path, fetch: api.fetch });
  const card = within(await screen.findByRole("region", { name: "Moneda" }));
  await user.click(card.getByRole("button", { name: "Cambiar moneda" }));
  const dialog = within(await screen.findByRole("dialog"));
  await user.type(dialog.getByRole("textbox", { name: /Nueva moneda/ }), "ABC");
  await user.type(dialog.getByRole("textbox", { name: /Motivo del cambio/ }), "Typo test");
  await user.click(dialog.getByRole("button", { name: "Cambiar moneda" }));
  expect(await dialog.findByText("Este no es un código de moneda ISO 4217.")).toBeDefined();
  expect(dialog.getByRole("textbox", { name: /Nueva moneda/ })).toHaveProperty("value", "ABC");
});

test("a reader sees the currency without the change action", async () => {
  const { api, path } = open(["organization.read"], () => Response.json(ORGANIZATION));
  await renderApp({ path, fetch: api.fetch });
  const card = within(await screen.findByRole("region", { name: "Moneda" }));
  expect(card.getByText("MXN")).toBeDefined();
  expect(card.queryByRole("button", { name: "Cambiar moneda" })).toBeNull();
});
