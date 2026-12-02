import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { apiError, makeMe } from "../../test/fake-api";
import { ALLOWED, CLOSURE_PATH, openClosure, readiness } from "./closure-test-helpers";

const REMOVAL_ID = "9b0f5f0e-6d9d-4c3a-8a0b-1c2d3e4f5a6b";
const RESOLVE_PATH = `/api/v1/ovitrap-removals/${REMOVAL_ID}/resolve/`;
const REASON = "Verified with the courier that the trap was lost";

const unrecovered = {
  reason: "removal_unrecovered",
  permission: "removal.resolve",
  id: REMOVAL_ID,
  code: "OVT-0123",
  link: "",
  target: { kind: "removal", id: REMOVAL_ID, code: "OVT-0123" },
} as const;

describe("W33 scheduled removal and blocker links", () => {
  test("resolving an unrecovered removal sends the documented body and clears the blocker", async () => {
    let isResolved = false;
    const { api } = await openClosure({
      me: makeMe({ ...ALLOWED, permissions: [...ALLOWED.permissions, "removal.resolve"] }),
      routes: {
        [`GET ${CLOSURE_PATH}`]: () =>
          Response.json(
            readiness({
              can_close: isResolved,
              blockers: isResolved ? [] : [unrecovered],
            }),
          ),
        [`POST ${RESOLVE_PATH}`]: () => {
          isResolved = true;
          return Response.json({ id: "resolution-1" }, { status: 201 });
        },
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Resolver" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("combobox", { name: "Resultado" }));
    await userEvent.click(await screen.findByRole("option", { name: "Se da por perdida" }));
    await userEvent.type(within(dialog).getByLabelText("Motivo"), REASON);
    await userEvent.click(within(dialog).getByRole("button", { name: "Registrar resolución" }));
    await waitFor(() => {
      expect(screen.queryByText("Ovitrampa no recuperada")).toBeNull();
    });
    expect(
      api.requests.filter(({ method, path }) => method === "POST" && path === RESOLVE_PATH),
    ).toHaveLength(1);
    expect(api.requests.find(({ path }) => path === RESOLVE_PATH)?.body).toEqual({
      expected_state: "unrecovered",
      outcome: "written_off",
      reason: REASON,
    });
  });

  test("a stale removal (409) shows the conflict and keeps the dialog open", async () => {
    await openClosure({
      me: makeMe({ ...ALLOWED, permissions: [...ALLOWED.permissions, "removal.resolve"] }),
      routes: {
        [`GET ${CLOSURE_PATH}`]: Response.json(readiness({ blockers: [unrecovered] })),
        [`POST ${RESOLVE_PATH}`]: apiError(409, "removal_conflict"),
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Resolver" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("combobox", { name: "Resultado" }));
    await userEvent.click(await screen.findByRole("option", { name: "Se recuperó después" }));
    await userEvent.type(within(dialog).getByLabelText("Motivo"), REASON);
    await userEvent.click(within(dialog).getByRole("button", { name: "Registrar resolución" }));
    expect((await within(dialog).findByRole("alert")).textContent).toContain("El retiro cambió");
  });

  test("the resolve action is hidden without removal.resolve", async () => {
    await openClosure({
      routes: { [`GET ${CLOSURE_PATH}`]: Response.json(readiness({ blockers: [unrecovered] })) },
    });
    await screen.findByText("Ovitrampa no recuperada");
    expect(screen.queryByRole("button", { name: "Resolver" })).toBeNull();
  });

  test("each blocker kind links to W30, W31, the point or the incident", async () => {
    await openClosure({
      routes: {
        [`GET ${CLOSURE_PATH}`]: Response.json(
          readiness({
            blockers: [
              {
                reason: "removal_review_pending",
                permission: "review_item.decide",
                id: "event-1",
                link: "",
                target: { kind: "review_item", id: "item-1", code: "OVT-1" },
              },
              {
                reason: "relocation_pending",
                permission: "relocation.decide",
                id: "proposal-1",
                link: "",
                target: { kind: "relocation", id: "proposal-1", code: "OVT-2" },
              },
              {
                reason: "removal_unconfirmed",
                permission: "field_event.sync",
                id: "trap-1",
                link: "",
                target: { kind: "point", id: "point-1", code: "P-9" },
              },
              {
                reason: "incident_quadrant_closure",
                permission: "incident.close",
                code: "I-0236",
                link: "/incidents/I-0236",
                target: { kind: "incident", id: "incident-1", code: "I-0236" },
              },
            ],
          }),
        ),
      },
    });
    const blockers = await screen.findByRole("region", { name: "Bloqueos pendientes" });
    expect(
      within(blockers).getByRole("link", { name: "Abrir revisión" }).getAttribute("href"),
    ).toBe("/operations/reviews?peek=item-1");
    expect(
      within(blockers).getByRole("link", { name: "Abrir reubicación" }).getAttribute("href"),
    ).toBe("/operations/relocations?code=proposal-1");
    expect(within(blockers).getByRole("link", { name: "Abrir punto" }).getAttribute("href")).toBe(
      "/quadrants/C-07/points/P-9",
    );
    expect(
      within(blockers).getByRole("link", { name: "Referencia: I-0236" }).getAttribute("href"),
    ).toBe("/incidents/I-0236");
  });

  test("an unconfirmed removal shows its scheduled day, or that none is scheduled", async () => {
    await openClosure({
      routes: {
        [`GET ${CLOSURE_PATH}`]: Response.json(
          readiness({
            blockers: [
              {
                reason: "removal_unconfirmed",
                permission: "field_event.sync",
                id: "trap-1",
                link: "",
                target: { kind: "point", id: "point-1", code: "P-9" },
                task_id: "task-1",
                task_due_date: "2026-12-03",
              },
              {
                reason: "removal_unconfirmed",
                permission: "field_event.sync",
                id: "trap-2",
                link: "",
                target: { kind: "point", id: "point-2", code: "P-10" },
              },
            ],
          }),
        ),
      },
    });
    expect(await screen.findByText(/Retiro programado para el/)).toBeDefined();
    expect(screen.getByText("Aún no hay tarea de retiro programada.")).toBeDefined();
  });

  test("scheduling removals needs both schedule.manage and quadrant.close", async () => {
    const blocked = {
      routes: {
        [`GET ${CLOSURE_PATH}`]: Response.json(
          readiness({
            blockers: [
              {
                reason: "removal_unconfirmed",
                permission: "field_event.sync",
                id: "trap-1",
                link: "",
                target: { kind: "point", id: "point-1", code: "P-9" },
              },
            ],
          }),
        ),
      },
    };
    const first = await openClosure(blocked);
    await screen.findByText("Retiro sin confirmar");
    expect(screen.queryByRole("button", { name: "Programar retiros" })).toBeNull();
    first.app.unmount();
    await openClosure({
      ...blocked,
      me: makeMe({ ...ALLOWED, permissions: [...ALLOWED.permissions, "schedule.manage"] }),
    });
    expect(await screen.findByRole("button", { name: "Programar retiros" })).toBeDefined();
  });
});
