import { screen, waitFor, within } from "@testing-library/react";
import type { BoundFunctions, queries } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createFakeApi, makeVoidReasonItems } from "../test/fake-api";
import type { FakeApiRoutes, RecordedRequest } from "../test/fake-api";
import { renderApp } from "../test/render-app";
import { IDENTITY_HEADER } from "../session/attestation";
import { FAKE_IDENTITY } from "../test/fake-api";
import { traceFleetReads, acceptFleetRead } from "../test/fleet-read-test-helpers";
import type { FleetRead, FleetReadTarget } from "../test/fleet-read-test-helpers";
import {
  ALLOWED,
  GET,
  LIST,
  fuelLoad,
  historyPage,
  motorcycle,
  motorcycleDetail,
  pageOf,
  serviceRecord,
} from "./fleet-fixtures";

export * from "./fleet-fixtures";

/** Direct `userEvent.*` waits a macrotask between actions; each call here is the same fresh setup without it. */
export const instant = () => userEvent.setup({ delay: null });
/** Fills a text field in one input event (per-keystroke renders of the heavy form dominate otherwise). */
export async function fill(field: HTMLElement, text: string) {
  const user = instant();
  await user.click(field);
  await user.paste(text);
}
/** B04's one raw-byte route is outside the old JSON-only fake recorder. No real network is used. */
function evidenceFetch(api: ReturnType<typeof createFakeApi>, routes: FakeApiRoutes) {
  return async (request: Request) => {
    const path = new URL(request.url).pathname;
    if (request.method !== "PUT" || !/^\/api\/v1\/field\/uploads\/[^/]+\/content\/$/.test(path))
      return api.fetch(request);
    const recorded: RecordedRequest = {
      method: "PUT",
      path,
      headers: request.headers,
      signal: request.signal,
      body: new Uint8Array(await request.clone().arrayBuffer()),
    };
    api.requests.push(recorded);
    const reply = routes[`PUT ${path}`];
    if (!reply) throw new Error(`No synthetic raw route for ${path}`);
    const answer = typeof reply === "function" ? await reply(recorded) : reply.clone();
    answer.headers.set(IDENTITY_HEADER, FAKE_IDENTITY);
    return answer;
  };
}
export function fleetEvidenceApi(routes: FakeApiRoutes) {
  const api = createFakeApi(routes);
  return { ...api, fetch: evidenceFetch(api, routes) };
}
function firstRecord(payload: unknown) {
  if (
    !payload ||
    typeof payload !== "object" ||
    !("results" in payload) ||
    !Array.isArray(payload.results)
  )
    return;
  const rows: unknown[] = payload.results;
  const first = rows[0];
  return first && typeof first === "object" ? { ...first } : undefined;
}
/** Existing list fixtures retain one server snapshot for the separate real detail request. */
function recordRoutes(routes: FakeApiRoutes) {
  let latest: Record<string, unknown> = motorcycle();
  const list = routes[GET] ?? pageOf();
  return {
    ...routes,
    [GET]: async (request: RecordedRequest) => {
      const reply = typeof list === "function" ? await list(request) : list.clone();
      if (reply.ok) {
        const payload: unknown = await reply.clone().json();
        const first = firstRecord(payload);
        if (first) latest = first;
      }
      return reply;
    },
    [`GET /api/v1/motorcycles/${motorcycle().id}/`]:
      routes[`GET /api/v1/motorcycles/${motorcycle().id}/`] ??
      (() => Response.json({ ...motorcycleDetail(), ...latest })),
  };
}
export async function openFleet(
  options: {
    path?: string;
    me?: typeof ALLOWED;
    routes?: FakeApiRoutes;
    language?: "en" | "es-MX";
  } = {},
) {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(options.me ?? ALLOWED),
    "GET /api/v1/catalogs/void-reason/items/": Response.json({
      count: 3,
      next: null,
      previous: null,
      results: makeVoidReasonItems(),
    }),
    [`GET /api/v1/motorcycles/${motorcycle().id}/services/`]: () => historyPage([serviceRecord()]),
    [`GET /api/v1/motorcycles/${motorcycle().id}/responsibility-letters/`]: () => historyPage([]),
    "GET /api/v1/fuel-loads/": () => historyPage([fuelLoad()]),
    "GET /api/v1/incidents/": () => historyPage([]),
    ...recordRoutes(options.routes ?? {}),
  });
  const reads: FleetRead[] = [];
  const app = await renderApp({
    path: options.path ?? LIST,
    fetch: traceFleetReads(evidenceFetch(api, options.routes ?? {}), reads),
    language: options.language ?? "es-MX",
  });
  return { api, app, reads };
}
export function settleFleet(
  opened: Awaited<ReturnType<typeof openFleet>>,
  options: {
    since: number;
    me?: typeof ALLOWED;
    center?: string;
    kind?: "list" | "record" | HistoryTarget;
    params?: Readonly<Record<string, string>>;
  },
) {
  const kind = options.kind ?? "record";
  const target: FleetReadTarget =
    kind === "list"
      ? { kind, ...(options.params ? { params: options.params } : {}) }
      : kind === "record"
        ? { kind, code: "M-03", id: motorcycle().id }
        : { kind: "history", id: motorcycle().id, tab: kind };
  return acceptFleetRead({
    client: opened.app.queryClient,
    me: options.me ?? ALLOWED,
    reads: opened.reads,
    since: options.since,
    target,
    ...(options.center ? { center: options.center } : {}),
  });
}
type HistoryTarget = "services" | "responsibility" | "fuel" | "incidents";

/** The shared void dialog (#80) asks for a catalog reason first; "Other" shows the free-text field. */
export async function otherReasonField(): Promise<HTMLTextAreaElement> {
  const dialog = within(await screen.findByRole("dialog"));
  await instant().selectOptions(await dialog.findByRole("combobox"), "other");
  return dialog.getByRole<HTMLTextAreaElement>("textbox");
}

/** Opens the "⋯" menu of the record header and returns the item with this name (or pattern). */
export async function menuItem(name: string | RegExp) {
  const open = screen.queryByRole("menuitem", { name });
  if (open) return open;
  await instant().click(await screen.findByRole("button", { name: /Más opciones|More options/ }));
  return screen.findByRole("menuitem", { name });
}
/** Opens the "⋯" menu and activates an enabled item. */
export async function chooseMenuAction(name: string | RegExp) {
  await instant().click(await menuItem(name));
}

type Dialog = BoundFunctions<typeof queries>;

/** Chooses an option of a Combobox (the app dropdown) by its visible label. */
export async function pickOption(dialog: Dialog, name: string, label: string) {
  await instant().click(dialog.getByRole("combobox", { name }));
  await instant().click(await screen.findByRole("option", { name: label }));
}
/** Picks a day (`YYYY-MM-DD`) in a DateField calendar. */
export async function pickDay(dialog: Dialog, label: string, iso: string) {
  await instant().click(dialog.getByRole("button", { name: new RegExp(label) }));
  const cell = await waitFor(() => {
    const found = document.querySelector<HTMLElement>(`[data-day="${iso}"] button`);
    if (!found) throw new Error(`day ${iso} not shown`);
    return found;
  });
  await instant().click(cell);
}
