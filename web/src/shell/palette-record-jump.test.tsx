import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import type { RecordType } from "../discovery/discovery-query";
import { createFakeApi, makeMe } from "../test/fake-api";
import { renderApp } from "../test/render-app";

// #449: a code typed (or scanned) in Ctrl+K opens that record's own page.
const JUMPS: readonly { type: RecordType; code: string; path: string }[] = [
  { type: "incident", code: "I-0236", path: "/incidents/I-0236" },
  { type: "motorcycle", code: "M-DEMO-01", path: "/fleet/motorcycles/M-DEMO-01" },
  { type: "quadrant", code: "C-07", path: "/quadrants/C-07/versions" },
  { type: "shift", code: "JOR-0273", path: "/operations/shifts/JOR-0273" },
  { type: "lot", code: "LOT-01", path: "/inventory/lots/LOT-01" },
  { type: "supply", code: "SUP-01", path: "/inventory/supplies/SUP-01" },
  { type: "location", code: "LOC-01", path: "/inventory/locations/LOC-01" },
  { type: "transfer", code: "TRF-0001", path: "/inventory/transfers/TRF-0001" },
  { type: "discrepancy", code: "DIF-0001", path: "/inventory/discrepancies/DIF-0001" },
  { type: "permit", code: "P-014", path: "/releases/permits/P-014" },
  { type: "release", code: "LIB-0042", path: "/releases/records/LIB-0042" },
  { type: "pcr", code: "PCR-0007", path: "/lab/pcr/PCR-0007" },
  { type: "center", code: "C-01", path: "/settings/organization/centers/C-01" },
  { type: "sample", code: "WS-0363", path: "/records/sample/WS-0363" },
];

function api(type: RecordType, code: string) {
  return createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions: ["home.read"] })),
    "GET /api/v1/search/": Response.json({
      q: code,
      groups: [{ type, count: 1, hits: [{ type, code, id: code, is_voided: false }] }],
    }),
  });
}

async function jump(query: string) {
  await userEvent.keyboard("{Control>}k{/Control}");
  const palette = screen.getByRole("dialog");
  await userEvent.type(within(palette).getByRole("combobox"), query);
  return palette;
}

test.each(JUMPS)("$type: typing $code and Enter opens $path", async ({ type, code, path }) => {
  const fake = api(type, code);
  const app = await renderApp({ fetch: fake.fetch });
  const palette = await jump(code);
  const hit = await within(palette).findByRole("option", { name: new RegExp(`^${code}`) });
  await waitFor(() => {
    expect(hit.getAttribute("aria-selected")).toBe("true");
  });
  await userEvent.keyboard("{Enter}");
  await waitFor(() => {
    expect(app.router.state.location.pathname).toBe(path);
  });
});

test("a scanned label searches its code and opens the record", async () => {
  const fake = api("shift", "JOR-0273");
  const app = await renderApp({ fetch: fake.fetch });
  const palette = await jump("wbf:1:shift:JOR-0273");
  await within(palette).findByRole("option", { name: /^JOR-0273/ });
  expect(fake.requests.some(({ path }) => path.includes("q=JOR-0273"))).toBe(true);
  await userEvent.keyboard("{Enter}");
  await waitFor(() => {
    expect(app.router.state.location.pathname).toBe("/operations/shifts/JOR-0273");
  });
});
