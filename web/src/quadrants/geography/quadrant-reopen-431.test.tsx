import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@wolbachia/api-client";
import { describe, expect, test, vi } from "vitest";
import { apiError } from "../../test/fake-api";
import {
  ALLOWED,
  QUADRANT_ID,
  openGeography,
  pageOf,
  quadrant,
  version,
} from "./geography-test-helpers";

vi.mock("./GeographyMap", () => ({ default: () => <div role="region" aria-label="Map" /> }));

const CLOSURE: Schemas["VersionClosure"] = {
  id: "closure-1",
  closed_at: "2026-11-05T15:00:00Z",
  inherited_from: null,
  created_by: "user-1",
  created_by_name: "Sara Supervisora",
  created_at: "2026-11-05T15:00:00Z",
};
const closedQuadrant = (closure = CLOSURE) => ({
  ...quadrant(),
  current_version: { ...version(3), is_closed: true, closure },
});
const reader = { ...ALLOWED, permissions: ["quadrant.read"] };
const closer = { ...reader, permissions: ["quadrant.read", "quadrant.close"] };

describe("#431 closed quadrant on W23", () => {
  test("says who closed it and when, and that saving keeps it closed", async () => {
    await openGeography({
      language: "en",
      me: reader,
      routes: { "GET /api/v1/quadrants/": pageOf([closedQuadrant()]) },
    });
    expect(await screen.findByText("Quadrant closed")).toBeDefined();
    expect(screen.getByText(/Closed by Sara Supervisora/)).toBeDefined();
    expect(screen.getByText(/Saving a new version does not open it/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Open quadrant" })).toBeNull();
  });

  test("marks an inherited closure", async () => {
    await openGeography({
      language: "en",
      me: reader,
      routes: {
        "GET /api/v1/quadrants/": pageOf([
          closedQuadrant({ ...CLOSURE, inherited_from: "closure-0" }),
        ]),
      },
    });
    expect(await screen.findByText(/Closure inherited from an earlier version/)).toBeDefined();
  });

  test("an open quadrant shows no banner", async () => {
    await openGeography({ language: "en", me: closer });
    await screen.findByRole("heading", { level: 1, name: "C-07" });
    expect(screen.queryByText("Quadrant closed")).toBeNull();
    expect(screen.queryByRole("button", { name: "Open quadrant" })).toBeNull();
  });

  test("opening needs a reason and posts it with the revision", async () => {
    const { api } = await openGeography({
      language: "en",
      me: closer,
      routes: {
        "GET /api/v1/quadrants/": pageOf([closedQuadrant()]),
        [`POST /api/v1/quadrants/${QUADRANT_ID}/reopen/`]: Response.json(
          {
            id: "reopening-1",
            closure: "closure-1",
            reason: "x",
            created_by: null,
            created_at: CLOSURE.closed_at,
          },
          { status: 201 },
        ),
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Open quadrant" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Open quadrant" }));
    expect(api.requests.some(({ method }) => method === "POST")).toBe(false);
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: /Reason for opening/ }),
      "Sampling resumes in the area",
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Open quadrant" }));
    await waitFor(() => {
      expect(api.requests.find(({ method }) => method === "POST")?.body).toEqual({
        expected_revision: 3,
        reason: "Sampling resumes in the area",
      });
    });
    expect(await screen.findByText("Quadrant opened")).toBeDefined();
  });

  test("while closed, the close action is disabled and says why", async () => {
    await openGeography({
      language: "en",
      me: closer,
      routes: { "GET /api/v1/quadrants/": pageOf([closedQuadrant()]) },
    });
    const close = await screen.findByRole("button", { name: "Close quadrant" });
    expect(close.getAttribute("aria-disabled")).toBe("true");
    expect(close.getAttribute("aria-describedby")).toBe(
      screen.getByText("Already closed").getAttribute("id"),
    );
    expect(screen.queryByRole("link", { name: "Close quadrant" })).toBeNull();
  });

  test("an open quadrant offers the close link", async () => {
    await openGeography({ language: "en", me: closer });
    expect(await screen.findByRole("link", { name: "Close quadrant" })).toBeDefined();
  });

  test("a conflict keeps the dialog open with a message", async () => {
    await openGeography({
      language: "en",
      me: closer,
      routes: {
        "GET /api/v1/quadrants/": pageOf([closedQuadrant()]),
        [`POST /api/v1/quadrants/${QUADRANT_ID}/reopen/`]: apiError(
          409,
          "quadrant_revision_conflict",
        ),
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Open quadrant" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: /Reason for opening/ }),
      "Sampling resumes in the area",
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Open quadrant" }));
    expect(await within(dialog).findByText(/changed while you were typing/)).toBeDefined();
  });
});
