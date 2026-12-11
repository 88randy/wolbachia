import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { centerStorageKey, writeCenter } from "../../centers/center-selection";
import { createFakeApi, makeMe, makeOrganization } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";

const SCOPE = {
  centers: { mode: "all" as const, ids: [] },
  quadrants: { mode: "all" as const, ids: [] },
};
const VERSION = {
  version: "demo-v1",
  effective_from: "2026-12-01T00:00:00Z",
  purposes: [],
  created_by_id: null,
  created_by_name: "Ana Pérez",
  created_at: "2026-12-01T00:00:00Z",
  bodies: [
    { locale: "es-MX", body: "Texto" },
    { locale: "en", body: "Text" },
  ],
};

function open(permissions: string[]) {
  const me = makeMe({ permissions, scope: SCOPE });
  const api = createFakeApi({
    "GET /api/v1/me/": () => Response.json(me),
    "GET /api/v1/centers/": () => Response.json({ results: [], count: 0 }),
    "GET /api/v1/organization/": () =>
      Response.json({ ...makeOrganization("norte", "Programa"), revision: 4 }),
    "GET /api/v1/privacy-notice/versions/": Response.json([VERSION]),
    "POST /api/v1/privacy-notice/versions/": Response.json(
      { ...VERSION, version: "v2" },
      { status: 201 },
    ),
  });
  writeCenter(centerStorageKey(me), "");
  return { api, run: () => renderApp({ path: "/settings/organization", fetch: api.fetch }) };
}

describe("ACC-06-G2 W68 privacy notice section", () => {
  test("an admin sees the history with its author and publishes a version", async () => {
    const { api, run } = open(["organization.read", "privacy_notice.manage"]);
    await run();
    const user = userEvent.setup();
    const section = within(await screen.findByRole("region", { name: "Aviso de privacidad" }));
    expect(await section.findByText("demo-v1")).toBeDefined();
    expect(section.getByText("Ana Pérez")).toBeDefined();
    await user.click(section.getByRole("button", { name: "Publicar versión" }));
    const panel = within(await screen.findByRole("dialog"));
    await user.type(panel.getByRole("textbox", { name: /^Versión/ }), "v2");
    await user.type(panel.getByRole("textbox", { name: /Texto en español/ }), "Nuevo texto");
    await user.click(panel.getByRole("button", { name: "Publicar" }));
    await waitFor(() => {
      const post = api.requests.find((request) => request.method === "POST");
      expect(post?.body).toEqual({
        version: "v2",
        body_es_mx: "Nuevo texto",
        body_en: "",
        purposes: [],
      });
    });
  });

  test("publishing needs the Spanish body", async () => {
    const { api, run } = open(["organization.read", "privacy_notice.manage"]);
    await run();
    const user = userEvent.setup();
    const section = within(await screen.findByRole("region", { name: "Aviso de privacidad" }));
    await user.click(await section.findByRole("button", { name: "Publicar versión" }));
    const panel = within(await screen.findByRole("dialog"));
    await user.type(panel.getByRole("textbox", { name: /^Versión/ }), "v2");
    await user.click(panel.getByRole("button", { name: "Publicar" }));
    expect(api.requests.some((request) => request.method === "POST")).toBe(false);
  });

  test("without the permission the section is hidden", async () => {
    const { api, run } = open(["organization.read"]);
    await run();
    await screen.findByRole("region", { name: "Moneda" });
    expect(screen.queryByRole("region", { name: "Aviso de privacidad" })).toBeNull();
    expect(api.requests.some((request) => request.path.includes("privacy-notice"))).toBe(false);
  });
});
