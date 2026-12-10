import { render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { expect, test } from "vitest";
import { setupI18n } from "../../i18n/setup-i18n";
import { ImportResultsTable } from "./ImportResultsTable";
import type { QuadrantImport } from "./use-quadrant-import";

type Feature = QuadrantImport["features"][number];

const square = {
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ],
  ],
} as unknown as Feature["geometry"];

const rows: Feature[] = [
  { index: 0, code: "Q-1", outcome: "valid", error_code: null, params: {}, geometry: square },
  {
    index: 1,
    code: "Q-2",
    outcome: "invalid",
    error_code: "quadrant_overlap",
    params: { other_code: "OLD-7", other_index: 0 },
    geometry: square,
  },
  { index: 2, code: "", outcome: "invalid", error_code: "future_code", params: {}, geometry: null },
];

test("each feature shows its outcome as text and its coded reason, never color alone", async () => {
  const i18n = await setupI18n("en");
  render(
    <I18nextProvider i18n={i18n}>
      <ImportResultsTable features={rows} />
    </I18nextProvider>,
  );
  const [valid, overlap, unknown] = screen.getAllByRole("row").slice(1);
  if (!valid || !overlap || !unknown) throw new Error("three body rows expected");
  expect(within(valid).getByText("Valid")).toBeTruthy();
  expect(within(overlap).getByText("Problem")).toBeTruthy();
  expect(within(overlap).getByText("Overlaps quadrant OLD-7.")).toBeTruthy();
  expect(within(unknown).getByText("Unrecognized problem.")).toBeTruthy();
});
