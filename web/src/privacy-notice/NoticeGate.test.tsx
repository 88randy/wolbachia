import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { describe, expect, test } from "vitest";
import { createFakeApi, makeMe } from "../test/fake-api";
import { renderApp } from "../test/render-app";

function notice(version: string, purposes: string[] = []) {
  return {
    version,
    locale: "es-MX",
    effective_from: "2026-12-01T00:00:00Z",
    body: `Texto del aviso ${version}`,
    purposes,
    acknowledged: false,
  };
}

function setup(version: string, purposes: string[] = []) {
  const me = (acknowledged: boolean) =>
    Response.json(
      makeMe({
        permissions: ["arco_request.read"],
        notice: { version, acknowledged },
      }),
    );
  const api = createFakeApi({
    "GET /api/v1/me/": me(false),
    "GET /api/v1/arco-requests/": Response.json({ next: null, previous: null, results: [] }),
    "GET /api/v1/privacy-notice/": Response.json(notice(version, purposes)),
    "POST /api/v1/privacy-notice/acknowledgments/": () => {
      api.setRoute("GET /api/v1/me/", me(true));
      return Response.json({
        version,
        channel: "web",
        acknowledged_at: "2026-12-11T10:00:00Z",
        consents: {},
      });
    },
  });
  return {
    api,
    user: userEvent.setup(),
    run: () => renderApp({ path: "/regulatory/arco-requests", fetch: api.fetch }),
  };
}

const ack = (api: ReturnType<typeof createFakeApi>) =>
  api.requests.find((request) => request.path.endsWith("/acknowledgments/"));

describe("ACC-06-G1 the web blocks until the current notice is acknowledged", () => {
  test("first time: a modal with the text blocks the page, and confirming opens it", async () => {
    const { api, user, run } = setup("v1");
    const app = await run();
    const dialog = await screen.findByRole("dialog", { name: "Aviso de privacidad" });
    expect(await within(dialog).findByText("Texto del aviso v1")).toBeDefined();
    expect(within(dialog).getByText(/versión v1/)).toBeDefined();
    // Escape never dismisses it.
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Aviso de privacidad" })).toBeDefined();
    expect(await axe(app.container)).toHaveNoViolations();
    await user.click(within(dialog).getByRole("button", { name: "Confirmo que leí el aviso" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Aviso de privacidad" })).toBeNull();
    });
    expect(ack(api)?.body).toEqual({
      version: "v1",
      channel: "web",
      locale: "es-MX",
      optional_purpose_consents: {},
    });
  });

  test("a new version asks again, with that version's text", async () => {
    const { run } = setup("v2");
    await run();
    const dialog = await screen.findByRole("dialog", { name: "Aviso de privacidad" });
    expect(await within(dialog).findByText("Texto del aviso v2")).toBeDefined();
    expect(within(dialog).getByText(/versión v2/)).toBeDefined();
  });

  test("a refused optional purpose is recorded as refused and never blocks", async () => {
    const { api, user, run } = setup("v1", ["analytics", "uieb_shipment"]);
    await run();
    const dialog = within(await screen.findByRole("dialog", { name: "Aviso de privacidad" }));
    await dialog.findByText("Texto del aviso v1");
    await user.click(dialog.getByRole("switch", { name: "uieb_shipment" }));
    await user.click(dialog.getByRole("button", { name: "Confirmo que leí el aviso" }));
    await waitFor(() => {
      expect(ack(api)?.body).toEqual({
        version: "v1",
        channel: "web",
        locale: "es-MX",
        optional_purpose_consents: { analytics: false, uieb_shipment: true },
      });
    });
  });

  test("an acknowledged notice does not block", async () => {
    const api = createFakeApi({
      "GET /api/v1/me/": Response.json(
        makeMe({
          permissions: ["arco_request.read"],
          notice: { version: "v1", acknowledged: true },
        }),
      ),
      "GET /api/v1/arco-requests/": Response.json({ next: null, previous: null, results: [] }),
    });
    await renderApp({ path: "/regulatory/arco-requests", fetch: api.fetch });
    await screen.findByRole("heading", { name: "Solicitudes ARCO" });
    expect(screen.queryByRole("dialog", { name: "Aviso de privacidad" })).toBeNull();
  });

  test("a failed confirmation says so and keeps the page blocked", async () => {
    const { api, user, run } = setup("v1");
    api.setRoute(
      "POST /api/v1/privacy-notice/acknowledgments/",
      () => new Response(null, { status: 500 }),
    );
    await run();
    const dialog = within(await screen.findByRole("dialog", { name: "Aviso de privacidad" }));
    await dialog.findByText("Texto del aviso v1");
    await user.click(dialog.getByRole("button", { name: "Confirmo que leí el aviso" }));
    expect(
      await dialog.findByText("No se pudo guardar tu confirmación. Inténtalo de nuevo."),
    ).toBeDefined();
  });
});
