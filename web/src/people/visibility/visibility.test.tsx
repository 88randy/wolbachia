import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Schemas } from "@wolbachia/api-client";
import { expect, test } from "vitest";
import { apiError, makeMe } from "../../test/fake-api";
import type { FakeApiRoutes } from "../../test/fake-api";
import { ALL_SCOPE, TRAINING_ME, openTrainings, page } from "../trainings/training-test-helpers";
import { shownParts } from "./visibility-parts";

const COURSE = "00000000-0000-4000-8000-000000000060";
const VERSION = "00000000-0000-4000-8000-000000000061";
const PATH = `/api/v1/trainings/${COURSE}/visibility/`;
const TITLE = "Lo que ve la persona";

type Read = Schemas["VisibilityRead"];

function visibility(overrides: Partial<Read> = {}): Read {
  return {
    item_kind: "training",
    item_id: COURSE,
    revision: 1,
    level: "outcome_only",
    parts: [],
    is_default: false,
    available_parts: ["validity", "course_name", "state", "evidence_summary"],
    always_visible_parts: ["course_name", "state"],
    history: [
      {
        id: VERSION,
        revision: 1,
        level: "outcome_only",
        parts: [],
        effective_from: "2026-11-09T12:00:00Z",
        created_at: "2026-11-09T12:00:00Z",
        author_name: "Synthetic author",
      },
    ],
    ...overrides,
  };
}

function receipt() {
  return {
    command_id: VERSION,
    id: VERSION,
    revision: 2,
    recorded_at: "2026-11-09T12:05:00Z",
    evaluation: null,
  };
}

async function openCourse(routes: FakeApiRoutes = {}, me: typeof TRAINING_ME = TRAINING_ME) {
  const app = await openTrainings({
    path: "/people/trainings?course=C-60",
    me,
    routes: {
      "GET /api/v1/trainings/": Response.json(
        page([{ id: COURSE, code: "C-60", name: "Synthetic course", current_version_id: VERSION }]),
      ),
      [`GET /api/v1/trainings/${COURSE}/versions/`]: Response.json(page([])),
      [`GET ${PATH}`]: Response.json(visibility()),
      ...routes,
    },
  });
  return { ...app, user: userEvent.setup({ delay: null }) };
}

async function openForm() {
  return within(await screen.findByRole("form", { name: TITLE }));
}

const posts = (app: Awaited<ReturnType<typeof openCourse>>) =>
  app.api.requests.filter((request) => request.method === "POST");

test("the preview renders only the parts the chosen level allows", async () => {
  const app = await openCourse();
  const form = await openForm();
  const preview = within(screen.getByRole("region", { name: "Vista previa" }));
  expect(preview.getByText("Nombre del curso")).toBeDefined();
  expect(preview.getByText("Estado")).toBeDefined();
  expect(preview.queryByText("Vigencia")).toBeNull();
  expect(preview.queryByText("Resumen de la evidencia")).toBeNull();

  await app.user.click(form.getByRole("radio", { name: /^Resultado completo/ }));
  expect(preview.getByText("Vigencia")).toBeDefined();
  expect(preview.getByText("Resumen de la evidencia")).toBeDefined();

  await app.user.click(form.getByRole("radio", { name: /^Partes elegidas/ }));
  expect(preview.queryByText("Vigencia")).toBeNull();
  await app.user.click(form.getByRole("checkbox", { name: /^Vigencia/ }));
  expect(preview.getByText("Vigencia")).toBeDefined();
  expect(preview.queryByText("Resumen de la evidencia")).toBeNull();
  // The always-shown parts are ticked and locked, never a choice.
  const locked = form.getByRole<HTMLInputElement>("checkbox", { name: /^Estado/ });
  expect(locked.checked).toBe(true);
  expect(locked.disabled).toBe(true);
});

test("the history lists each published version with its author", async () => {
  await openCourse();
  await openForm();
  const history = within(screen.getByRole("list", { name: "Versiones publicadas" }));
  expect(history.getByText(/Versión 1/)).toBeDefined();
  expect(history.getByText(/Synthetic author/)).toBeDefined();
});

test("saving publishes a new version with the reviewed revision and the ticked parts", async () => {
  const app = await openCourse({ [`POST ${PATH}`]: Response.json(receipt(), { status: 201 }) });
  const form = await openForm();
  await app.user.click(form.getByRole("radio", { name: /^Partes elegidas/ }));
  // At least one part is required before anything is sent.
  await app.user.click(form.getByRole("button", { name: "Publicar versión" }));
  expect(await screen.findByText("Elige al menos una parte para mostrar.")).toBeDefined();
  expect(posts(app)).toHaveLength(0);

  await app.user.click(form.getByRole("checkbox", { name: /^Vigencia/ }));
  await app.user.click(form.getByRole("button", { name: "Publicar versión" }));
  await waitFor(() => {
    expect(posts(app)).toHaveLength(1);
  });
  expect(posts(app)[0]?.body).toMatchObject({
    expected_revision: 1,
    level: "selected",
    parts: ["validity"],
  });
  expect(posts(app)[0]?.body).toHaveProperty("command_id");
  expect(await screen.findByText("Versión publicada.")).toBeDefined();
});

test("a stale revision shows the conflict and reloads the current setting", async () => {
  const app = await openCourse({ [`POST ${PATH}`]: apiError(409, "conflict") });
  const form = await openForm();
  await app.user.click(form.getByRole("radio", { name: /^Resultado completo/ }));
  const current = visibility({ revision: 2, level: "selected", parts: ["validity"] });
  app.api.setRoute(`GET ${PATH}`, Response.json(current));
  await app.user.click(form.getByRole("button", { name: "Publicar versión" }));
  expect(await screen.findByText(/Alguien más cambió este ajuste/)).toBeDefined();
  await waitFor(() => {
    const reloaded = within(screen.getByRole("form", { name: TITLE }));
    const radio = reloaded.getByRole<HTMLInputElement>("radio", { name: /^Partes elegidas/ });
    expect(radio.checked).toBe(true);
  });
  const reads = app.api.requests.filter((request) => request.path === PATH);
  expect(reads.filter((request) => request.method === "GET").length).toBeGreaterThan(1);
});

test("an unknown part reported by the server shows on the parts field", async () => {
  const app = await openCourse({
    [`POST ${PATH}`]: Response.json(
      {
        code: "validation_error",
        detail: "Fake validation_error.",
        fields: { parts: [{ code: "visibility_part_unknown", params: { part: "secret" } }] },
      },
      { status: 400 },
    ),
  });
  const form = await openForm();
  await app.user.click(form.getByRole("radio", { name: /^Partes elegidas/ }));
  await app.user.click(form.getByRole("checkbox", { name: /^Vigencia/ }));
  await app.user.click(form.getByRole("button", { name: "Publicar versión" }));
  expect(await screen.findByText(/La parte «secret» no existe/)).toBeDefined();
});

test("without training.manage the control is hidden and never read", async () => {
  const me = makeMe({ permissions: ["training.read"], scope: ALL_SCOPE });
  const app = await openCourse({}, me);
  await screen.findByRole("region", { name: "Synthetic course" });
  expect(screen.queryByRole("form", { name: TITLE })).toBeNull();
  expect(app.api.requests.some((request) => request.path === PATH)).toBe(false);
});

test("shownParts keeps the always-visible parts at every level", () => {
  const base = {
    available: ["validity", "course_name", "state"],
    always: ["course_name", "state"],
  } as const;
  expect(shownParts({ ...base, level: "outcome_only", selected: ["validity"] })).toEqual([
    "course_name",
    "state",
  ]);
  expect(shownParts({ ...base, level: "selected", selected: ["validity"] })).toEqual([
    "validity",
    "course_name",
    "state",
  ]);
  expect(shownParts({ ...base, level: "full", selected: [] })).toEqual(base.available);
});
