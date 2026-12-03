import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { ALLOWED, DETAIL, decision, openShift, shiftDetail } from "./shift-test-helpers";

const SUMMARY = {
  points: 3,
  readings: 4,
  placements: 2,
  checks: 4,
  removals: 1,
  releases: 0,
  incidents: [{ id: "00000000-0000-4000-8000-0000000000a1", code: "I-0236" }],
  items: {
    count: 1,
    next: null,
    previous: null,
    results: [
      {
        id: "00000000-0000-4000-8000-0000000000b1",
        type: "ovitrap.check",
        code: "OVT-0042",
        device_time: "2026-11-03T15:00:00Z",
        status: "accepted",
        link: { kind: "ovitrap", code: "OVT-0042" },
      },
    ],
  },
};

test("W29 shows the work summary, the courier state and the reply under the observation", async () => {
  const observed = {
    ...decision("observe"),
    replies: [
      {
        id: "00000000-0000-4000-8000-0000000000c1",
        decision: decision("observe").id,
        event: "00000000-0000-4000-8000-0000000000c2",
        note: "Odometer photo retaken",
        evidence_ids: ["00000000-0000-4000-8000-0000000000c3"],
        device_time: "2026-11-04T16:00:00Z",
        server_received_at: "2026-11-04T16:01:00Z",
        created_by: ALLOWED.user.id,
      },
    ],
  };
  const base = shiftDetail();
  await openShift({
    shift: shiftDetail({
      validation: { ...base.validation, kind: "observe", courier_state: "reply_received" },
      validation_timeline: [observed],
    }),
    routes: { ["GET " + DETAIL + "work-summary/"]: () => Response.json(SUMMARY) },
  });
  const summary = await screen.findByRole("region", { name: "Trabajo de la jornada" });
  expect(within(summary).getByText("OVT-0042")).toBeDefined();
  expect(within(summary).getByRole("link", { name: "I-0236" })).toBeDefined();
  expect(await screen.findByText("El repartidor respondió")).toBeDefined();
  expect(screen.getByText("Odometer photo retaken")).toBeDefined();
});

test("W29 shows an unavailable work summary as an error with retry, keeping the shift readable", async () => {
  await openShift({
    routes: { ["GET " + DETAIL + "work-summary/"]: () => new Response("{}", { status: 500 }) },
  });
  expect(await screen.findByRole("list", { name: "Historial de validación" })).toBeDefined();
  expect(await screen.findAllByRole("button", { name: /Reintentar/ })).not.toHaveLength(0);
});
