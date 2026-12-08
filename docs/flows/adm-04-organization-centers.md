# Flow ADM-04: organization settings and centers (W68, center admin)

- **Roles:** admin (web W68 `/settings/organization` with `organization.read`/`.update`; center admin `/settings/organization/centers`, `/centers/$code`, `/centers/$code/close` with `center.read`/`.create`/`.update`/`.deactivate`). Supervisor and others read the organization and centers, but cannot change them.
- **Goal:** keep the organization's name, time zone, epi week, languages, logo, label phone, support contact and phones; create and rename centers; close a center through a checklist (open shifts, stock, motorcycles, active quadrants) with bulk moves, then deactivate it with a reason; reactivate it if needed. Nothing is deleted.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the API of both parts (O1–O5, C1–C9) and for W68 (`w-03.test.tsx` passes). The center screens have no Vitest, so their UI is NO VERIFICADO (G1). Closing does not consider people whose only center is the closed one (G2).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin
  participant API as /api/v1
  A->>API: W68 GET /organization/ (revision) ; PATCH {expected_revision, ...} ; POST /organization/logo/
  A->>API: GET /centers/?page&search&ordering&include_inactive&code
  A->>API: POST /centers/ {code, name} ; PATCH /centers/{id}/ {name}
  A->>API: close page: GET /centers/{id}/readiness/
  opt blockers
    A->>API: POST /centers/{id}/move-motorcycles/ {destination_center}
    A->>API: POST /centers/{id}/move-stock/ {destination_location}
    Note over A: open shifts close on the phone; quadrants close in W33
  end
  A->>API: POST /centers/{id}/deactivate/ {reason}
  API-->>A: 200 inactive | 409 center_has_active_work {blocked_by}
  A->>API: POST /centers/{id}/reactivate/
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W68 | open settings | `GET /organization/` | fields + `revision` | 2 | COMPLETO-RECORRIDO (O1) + `w-03.test.tsx` |
| 2 | W68 | save changes | `PATCH /organization/ {expected_revision, …}` (`organization-requests.ts:11-18`) | revision +1; stale → 409 | — | COMPLETO-RECORRIDO (O2, O3) |
| 3 | W68 | upload logo (PNG/JPEG/WebP → PNG) | `POST /organization/logo/` multipart | logo stored | — | COMPLETO-AUTO (`logo-upload.test.tsx`, `branding.test.ts`); not replayed (would change the shared org); `GET /organization/logo/` 404 when none (O4) |
| 4 | centers list | search, include inactive, sort name/code/updated | `GET /centers/?page&page_size&search&include_inactive&ordering` (`centers-api.ts:42-56`) | server paged, counts per center | 5 | COMPLETO-RECORRIDO API (C1, C8); UI NO VERIFICADO (G1) |
| 5 | centers list / detail | create, rename | `POST /centers/`, `PATCH /centers/{id}/` (`use-center-form.ts:29-33`) | audit `center.create` / `center.update` | 6 | COMPLETO-RECORRIDO API (C2–C4) |
| 6 | close page | checklist | `GET /centers/{id}/readiness/` (`centers-api.ts:78-89`) | rows with count, blocking flag, permission, role | 7 | COMPLETO-RECORRIDO API (C5) |
| 7 | close page | move motorcycles / stock | `POST /centers/{id}/move-motorcycles/`, `/move-stock/` (`use-bulk-move.ts:17-21`) | per-item results | 8 | COMPLETO-RECORRIDO API on an empty center (C6); with items COMPLETO-AUTO (`test_center_admin.py`) |
| 8 | close page | reason, deactivate (enabled when all blocking rows are 0 and reason ≥ 5) | `POST /centers/{id}/deactivate/ {reason}` (`use-close-reason.ts`) | inactive, audit | 9 | COMPLETO-RECORRIDO API (C7) |
| 9 | detail | reactivate | `POST /centers/{id}/reactivate/` | active again, audit | — | COMPLETO-RECORRIDO API (C9) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a7/reg_adm.py` (tag `WBF-a7-8eae77`), web sessions. No demo center was closed.

- **O1:** `demo-admin` `GET /organization/` → 200, keys `country, emergency_phone, epi_week, id, label_phone, languages, logo_url, name, revision, slug, support_contact, timezone, work_phone`; revision 1, `America/Merida`, `iso`, `[es-MX, en]`.
- **O2:** stale `expected_revision` → 409 `stale_revision` with `blocked_by [{reason: stale_revision, unblocked_by_role: admin}]`. Invalid time zone → 400 `invalid_timezone`. `work_phone "55 1234"` → 400 `invalid_e164`.
- **O3:** saving the same `support_contact` with the current revision → 200, revision 1 → 2 (a no-change save still bumps the revision).
- **O4:** `GET /organization/logo/` → 404 (the demo org has no logo). **O5:** `demo-supervisor` PATCH → 403; GET → 200.
- **C1:** `GET /centers/?page_size=5&ordering=name` → 2 active centers; row keys include `quadrant_count, warehouse_count, motorcycle_count, deactivated_*`.
- **C2:** create `WBF-A78EAE77` → 201 active, counts 0. **C3:** same code in lower case → 400 `center_code_taken`; `bad code!` → 400 `invalid_code`; `demo-supervisor` create → 403. **C4:** rename → 200, code unchanged; `?code=WBF-A78EAE77&include_inactive=true` finds it.
- **C5:** readiness of the new center → all rows 0. Readiness of `C-DEMO-01` (read only) → `open_shifts 5, stock 9, motorcycles 5, active_quadrants 6` blocking and `people_only_here 1` not blocking.
- **C6:** move motorcycles to `C-DEMO-01` and move stock to a warehouse of another center → 200 `{results: []}` (nothing to move). Moving motorcycles to the same center → 404.
- **C7:** deactivate with reason `short` (5 characters) → 200 inactive (minimum is 5, G3). Deactivate again → 409 `center_state_conflict`.
- **C8:** `?search=<code>` → 0; with `include_inactive=true` → 1.
- **C9:** reactivate → 200 active; deactivate again with a full reason → 200 inactive.
- **Audit (ORM read):** 5 `PlatformAuditEntry` rows for the center: `center.create`, `center.update` (with previous name), `center.deactivate` (reason), `center.reactivate`, `center.deactivate`, all by `demo-admin`. None is shown in the web (G4).

## Lists, states and validations
- Centers: page paging (25), search code/name, ordering `code|name|updated_at`, inactive hidden unless `include_inactive=true`; `code` lookup for human routes (`/centers/$code`).
- Code `^[A-Za-z0-9][A-Za-z0-9_-]{0,49}$`, unique per organization ignoring case, immutable; name required. Creating needs `center.create` over **all** centers.
- Deactivation reason 5–500 characters; refused with 409 `center_has_active_work` and `blocked_by` while any blocking row is not zero (`backend/organizations/centers.py:170-196`); concurrent `shift.open` answers 429 (`test_center_admin.py`).
- Organization: optimistic revision; languages `es-MX`/`en`; epi week `iso`/`mmwr`; phones E.164; country read-only.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Another admin saved W68 first | 409 `stale_revision`; the draft is kept for review | O2; `w-03.test.tsx` revision conflict case |
| A shift opens while closing | 429, retry | `test_center_admin.py::test_deactivate_answers_429_while_a_shift_open_holds_the_center` |
| Motorcycle moved or voided after the checklist was read | item `skipped` with reason | `test_center_admin.py::test_a_motorcycle_moved_elsewhere_after_the_list_is_skipped` |
| Second admin moves the same stock | conflict, no duplicate transfer | `test_center_admin.py::test_move_stock_by_a_second_admin_conflicts_instead_of_duplicating` |
| Session expired during a W68 save | no replay after re-authentication | `w-03.test.tsx` 401 journey |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_center_admin.py` (17), `test_organizations_b_01.py` (36) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | pass (part of a 171/171 run) |
| Web | `src/settings/organization/` (`w-03.test.tsx` 14, `branding.test.ts`, `logo-upload.test.tsx`, `organization-cache.test.ts`, `use-organization-draft.test.ts`, `scope-draft.test.ts`), `src/router/area-access.test.ts` | `cd web && npx vitest run src/settings/organization src/router/area-access.test.ts …` | pass (part of an 11-file, 89/89 run) |
| Web | center admin screens (`settings/organization/centers/*`) | — | no tests (G1) |

## Gaps found in this flow
- **ADM-04-G1:** no Vitest for the center list, detail, form and close checklist (`web/src/settings/organization/centers/`). Blocks: integral test no (API replayed). Destination: #431.
- **ADM-04-G2:** closing ignores people whose only center is the closed one: `people_only_here` is not blocking (`backend/organizations/center_closure.py:118`). After such a closure those couriers keep a scope that points to an inactive center. Blocks: integral test no; production yes if a center with couriers is closed. Destination: owner question, then backlog.
- **ADM-04-G3:** the deactivation reason minimum is 5 characters (`backend/organizations/serializers.py:12`, `web/.../use-close-reason.ts:6`), while the shared rule for reasons is 10 visible characters (`backend/core/void_reason.py`). Blocks: no. Destination: backlog.
- **ADM-04-G4:** the center history (`PlatformAuditEntry`: create, rename, deactivate, reactivate) is not shown anywhere; after a reactivation the detail page loses the previous reason, because the row fields are cleared (`backend/organizations/centers.py:206-218`). Blocks: no. Destination: backlog.
- **ADM-04-G5:** a save without changes still increments the organization revision (O3), which can produce needless 409s for a second admin. Blocks: no. Destination: backlog.
- **ADM-04-G6:** inactive centers keep appearing as rows in W56 comparisons (see DSH-04-G3). Destination: backlog.
- **Data left on `wbflows`:** center `WBF-A78EAE77` "WBF a7 replay center renamed", inactive (reason "Replay center closed again by agent a7"), 5 audit entries; organization `demo` revision 1 → 2 (same `support_contact`).

## Questions for the owner
- Should closing a center be blocked while people have only that center in their scope, or should the close flow move them to another center?
- Can a closed center be reactivated freely, or only by the platform admin?
