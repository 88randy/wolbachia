import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test } from "vitest";
import { apiError, makeVoidReasonItems } from "../test/fake-api";
import { BAG, COUNT, count, openCount, pageOf } from "./count-test-helpers";

const withHidden = (results: unknown[], hidden: number) =>
  Response.json({
    count: results.length,
    next: null,
    previous: null,
    results,
    hidden_by_qa_count: hidden,
  });

beforeEach(() => {
  window.sessionStorage.clear();
});

describe("#431 blind QA on W35", () => {
  test("history says how many counts quality control hides", async () => {
    await openCount({
      history: true,
      language: "en",
      routes: { "GET /api/v1/egg-counts/": withHidden([count()], 2) },
    });
    expect(await screen.findByText("Counts hidden by quality control: 2")).toBeDefined();
  });

  test("history shows no note when nothing is hidden", async () => {
    await openCount({
      history: true,
      language: "en",
      routes: { "GET /api/v1/egg-counts/": withHidden([count()], 0) },
    });
    await screen.findAllByText("Ana Contadora");
    expect(screen.queryByText(/hidden by quality control/)).toBeNull();
  });

  test("correcting somebody else's count answers 403 with who can do it", async () => {
    await openCount({
      history: true,
      language: "en",
      routes: {
        "GET /api/v1/egg-counts/": pageOf([count()]),
        "GET /api/v1/catalogs/void-reason/items/": pageOf(makeVoidReasonItems()),
        [`GET /api/v1/egg-counts/${COUNT}/void-context/`]: Response.json({
          id: COUNT,
          kind: "count",
          bag_id: BAG,
          current_revision: 1,
          is_current: true,
          blocked_by: [],
        }),
        [`POST /api/v1/egg-counts/${COUNT}/void/`]: apiError(403, "permission_denied"),
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Correct egg count" }));
    await userEvent.selectOptions(
      await screen.findByRole("combobox", { name: "Void reason" }),
      "duplicate",
    );
    await userEvent.type(screen.getByRole("textbox", { name: "Explanation" }), "Wrong observation");
    await userEvent.type(screen.getByRole("textbox", { name: "Replacement egg count" }), "15");
    await userEvent.click(screen.getByRole("button", { name: "Void and save replacement" }));
    expect(await screen.findByText(/only by whoever entered it or a supervisor/)).toBeDefined();
  });
});
