import { act, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
import { makeMe } from "../test/fake-api";
import { renderApp } from "../test/render-app";

beforeEach(() => {
  window.sessionStorage.clear();
});

test("the breadcrumb returns from a record to its list with the last filters and sorting", async () => {
  const { router } = await renderApp({
    path: "/fleet/motorcycles?code=M-03&ordering=plate",
    me: makeMe({ permissions: ["motorcycle.read"] }),
  });
  await waitFor(() => {
    expect(router.state.location.search).toMatchObject({ code: "M-03", ordering: "plate" });
  });

  await act(async () => {
    await router.navigate({ to: "/fleet/motorcycles/$code", params: { code: "M-03" } });
  });

  const trail = await screen.findByRole("navigation", { name: "Ruta de navegación" });
  const href = within(trail)
    .getAllByRole("link")
    .map((link) => link.getAttribute("href") ?? "")
    .find((target) => target.startsWith("/fleet/motorcycles"));
  expect(href).toContain("code=M-03");
  expect(href).toContain("ordering=plate");
});
