import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { createFakeApi, makeMe } from "../test/fake-api";
import { renderApp } from "../test/render-app";
import type { HistoryEntry, RecordType, SearchGroup } from "./discovery-query";
import { historyText } from "./history-text";

const LAB_RECORDS = [
  {
    type: "sample",
    code: "WS-0363",
    label: "Samples",
    kind: "sample.collect",
    text: "Sample collected",
  },
  { type: "bag", code: "B-0363", label: "Bags", kind: "bag.receive", text: "Bag received" },
] as const;

function discoveryApi() {
  return createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions: ["home.read"] })),
  });
}

function searchGroup(type: RecordType, code: string): SearchGroup {
  return { type, count: 6, hits: [{ type, code, id: code, is_voided: false }] };
}

function historyEntry(kind: string): HistoryEntry {
  return {
    source_type: "lab_fact",
    source_id: "0363",
    kind,
    occurred_at: "2026-11-30T12:00:00Z",
    author: null,
    reason: null,
    params: {},
    refs: LAB_RECORDS.map(({ type, code }) => ({ type, code })),
  };
}

test.each(LAB_RECORDS)(
  "$type search card opens history and preserves its View all filter",
  async ({ type, code, label }) => {
    const api = discoveryApi();
    api.setRoute("GET /api/v1/search/", Response.json({ groups: [searchGroup(type, code)] }));
    const app = await renderApp({ path: "/search?q=0363", fetch: api.fetch, language: "en" });

    await screen.findByRole("heading", { name: `${label} · 6` });
    expect(screen.getByRole("link", { name: code }).getAttribute("href")).toBe(
      `/records/${type}/${code}`,
    );
    expect(screen.getByRole("link", { name: "View history" }).getAttribute("href")).toBe(
      `/records/${type}/${code}`,
    );
    await userEvent.click(screen.getByRole("button", { name: "View all (6)" }));

    await waitFor(() => {
      expect(app.router.state.location.search["type"]).toBe(type);
      expect(
        api.requests.some(
          ({ path }) => path.includes(`type=${type}`) && path.includes("page_size=25"),
        ),
      ).toBe(true);
    });
    expect(screen.getByRole("button", { name: "View all types" })).toBeTruthy();
  },
);

test.each(LAB_RECORDS)(
  "$type history requests its facts and links related lab records",
  async ({ type, code, kind, text }) => {
    const api = discoveryApi();
    const path = `/api/v1/records/${type}/${code}/history/`;
    api.setRoute(
      `GET ${path}`,
      Response.json({
        record: { type, code, id: code, is_voided: false },
        results: [historyEntry(kind)],
        next_cursor: null,
      }),
    );

    await renderApp({ path: `/records/${type}/${code}`, fetch: api.fetch, language: "en" });

    await screen.findByText(text);
    expect(
      screen.queryByText("We could not find this record, or you do not have access to it."),
    ).toBeNull();
    expect(screen.getByRole("link", { name: "Related: Sample WS-0363" }).getAttribute("href")).toBe(
      "/records/sample/WS-0363",
    );
    expect(screen.getByRole("link", { name: "Related: Bag B-0363" }).getAttribute("href")).toBe(
      "/records/bag/B-0363",
    );
  },
);

test.each([
  ["sample.collect", "discovery.kind.sampleCollect"],
  ["sample.receive", "discovery.kind.sampleReceive"],
  ["sample.result", "discovery.kind.sampleResult"],
  ["bag.receive", "discovery.kind.bagReceive"],
  ["lab.rejection", "discovery.kind.labRejection"],
  ["lab.recount", "discovery.kind.labRecount"],
  ["lab.adjudication", "discovery.kind.labAdjudication"],
])("%s uses its dedicated timeline message", (kind, key) => {
  expect(historyText(kind, {}).key).toBe(key);
});
