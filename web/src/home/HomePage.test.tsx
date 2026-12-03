import { screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { createFakeApi, makeMe } from "../test/fake-api";
import { renderApp } from "../test/render-app";

function summary(severity: string) {
  return {
    cutoff: "2026-12-02T12:00:00Z",
    cards: [],
    critical: [{ type: "incident", code: "I-0236", severity, deadline: null }],
    attention: [],
    link_filters: {},
    support: null,
  };
}

async function inboxTitle(severity: string) {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions: ["home.read"] })),
    "GET /api/v1/home/summary/": Response.json(summary(severity)),
  });
  await renderApp({ path: "/", fetch: api.fetch });
  await screen.findByText("I-0236");
}

test("home inbox: a known severity shows its registry label", async () => {
  await inboxTitle("critical");
  expect(screen.getAllByText("Crítica").length).toBeGreaterThan(0);
});

test("home inbox: an unknown severity shows 'Estado desconocido', never the raw value", async () => {
  await inboxTitle("catastrophic");
  expect(await screen.findByText("Estado desconocido")).toBeDefined();
  expect(screen.queryByText("catastrophic")).toBeNull();
});
