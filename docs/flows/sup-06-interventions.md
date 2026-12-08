# SUP-06: third-party interventions (W32), shown as markers on dashboards

- **Roles:** supervisor and entomologist (`intervention.read`, `intervention.create`; W32 `/scheduling/interventions`); admin holds both too. Coordinator, warehouse and courier get 403 (design roles SUP, ENT: `docs/web-screens.md:68`).
- **Goal:** record spraying, fogging or larvicide done by other institutions (type, product, institution, blocks, dates) so nobody repeats or contradicts it, and show those interventions as context (markers) on the entomology, prevalence and operations dashboards. A wrong record is voided with a reason, never deleted.
- **Priority:** P3.
- **Status:** PARCIAL. Listing, filtering and creating work through the exact API calls W32 makes (I1–I17, I21–I23, COMPLETO-RECORRIDO for the API; W32 has no Vitest or e2e test, so the screen itself is NO VERIFICADO, SUP-06-G5). A record cannot be voided or corrected and a double submit creates a duplicate (G1, the 12-01 audit finding is still open). No dashboard shows interventions (G3). The demo catalog offers only "Other (specify)" (G4).

## Diagram

```mermaid
sequenceDiagram
  actor S as Supervisor / Entomologist (W32)
  participant API as /api/v1
  participant D as Dashboards W53 / W54 / W55
  S->>API: GET /third-party-interventions/?page&page_size=25&date_from&date_to&ordering
  S->>API: GET /catalogs/intervention-type/items/?is_active=true (types)
  S->>API: GET /lookups/blocks/?page_size (block picker)
  S->>API: POST /third-party-interventions/ {type, other_text, product, source, blocks[], date_from, date_to}
  API-->>S: 201 Intervention {type_code, type_label{es,en}, blocks[ids], created_by_name}
  Note over S,API: no detail, no void, no correction (G1)
  Note over D: no endpoint or widget reads interventions (G3)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | Scheduling home (`SchedulingHome.tsx:31-36`, `use-cycle-status.ts:29-31`) | see the interventions step and its count | `GET /third-party-interventions/?page=1&page_size=1` (only with `intervention.read`) | count in the cycle card | 2 | API COMPLETO-RECORRIDO (I3, I13); screen NO VERIFICADO (G5) |
| 2 | W32 list (`W32Page.tsx`, `intervention-table.ts`) | list, filter by dates, sort | `GET /third-party-interventions/?page&page_size=25&date_from&date_to&ordering` (`scheduling-queries.ts:164-182`) | rows: type (+ Other text), product, institution, block count, date range; quick view with author and created time | 3 | API COMPLETO-RECORRIDO (I3, I13–I17); screen NO VERIFICADO (G5) |
| 3 | W32 "New intervention" (`NewInterventionDialog.tsx`, `InterventionForm.tsx`) | load types and blocks | `GET /catalogs/intervention-type/items/?is_active=true&page_size=…`, `GET /lookups/blocks/?page_size=…` (`scheduling-queries.ts:184-216`) | demo: one type `other`; 18 blocks | 4 | API COMPLETO-RECORRIDO (I1, I2); G4 |
| 4 | W32 form | submit (`use-intervention-form.ts:34-46,63,81`: all fields, at least one block, Other text, `to >= from` checked in the browser) | `POST /third-party-interventions/` (`backend/geography/decisions/interventions.py:48-90`) | intervention + one link per block, under row locks; scope checked per quadrant | list refresh + toast | COMPLETO-RECORRIDO (I4, I11, I22) + validations I5–I12 |
| 5 | W32 row | correct or void a wrong record | none (`InterventionViewSet` is list + create only, `backend/geography/decisions/views.py:29-33`) | — | — | FALTANTE (I18–I20, G1) |
| 6 | W53 / W54 / W55 | see interventions as markers | none (`grep -rn intervention backend` finds no analytics code; `web/src/dashboards/prevalence/README.md:49-50` defers it to #122, which is closed) | — | — | FALTANTE (G3) |

## Replay evidence (isolated stack `wbflows`, 2026-12-08)

Script outside git: `scratchpad/replay/b7/r4.py`. Users: `demo-supervisor-2`, `demo-entomologist-2` (web sessions); `demo-courier-5` (phone), `demo-coordinator`, `demo-warehouse` (web).

- **I0:** supervisor-2 scope `centers all, quadrants all`; holds `intervention.create`, `intervention.read`.
- **I1:** `GET /catalogs/intervention-type/items/?is_active=true` → 200, one item: `other`, `is_other true`, "Otro (especificar)".
- **I2:** `GET /lookups/blocks/?page_size=200` → 200, 18 blocks `{id, code, quadrant}` (e.g. `Q-MER-01-B1`).
- **I3:** list before → 200, count 0.
- **I4:** create (type Other + text, product, institution, 2 blocks, 2026-12-01..03) → 201 with `type_code other`, `type_label {es, en}`, `blocks` as ids, `created_by`.
- **I4b:** the same body again → 201 with a new id: a duplicate (no command id or idempotency).
- **I5:** `date_to` before `date_from` → 400 `date_to: invalid_date_range`. **I6:** no blocks → 400 `blocks: empty`. **I7:** unknown block → 404. **I8:** blank product → 400 `product: blank`. **I10:** Other with blank text → 400 `other_text: required`. **I12:** unknown type → 404.
- **I11:** Other with text on a third block → 201.
- **I13:** `date_from=2026-12-02&date_to=2026-12-02&ordering=date_from` (overlap) → count 3. **I14:** `date_from=2026-12-04` → 0. **I15:** `block=<id>` → 2. **I16:** `ordering=product` (not allowed) → 200, silently ignored. **I17:** `date_from=not-a-date` → 400 `date_from: invalid`.
- **I18–I20:** `DELETE`, `PATCH`, `PUT /third-party-interventions/{id}/`, `POST …/{id}/void/` and `GET …/{id}/` → 404 (no such routes).
- **I21–I22:** entomologist-2 lists 3 and creates one → 201.
- **I23:** courier-5, coordinator, warehouse → 403 on list and create.

## Lists, states and validations
- Server paging (25), filters `date_from` / `date_to` (overlap of the range) in the query string, sort by `date_from` or `created_at` (`ordering_fields` also allows `date_to`); the API also filters by `type` and `block`, which W32 does not offer.
- Empty list: "no data" with the create action for creators, read-only text otherwise (`W32Page.tsx:60-72`). No "Include voided" toggle (`supportsVoided: false`, `intervention-table.ts`), because nothing can be voided.
- Validations (server): active catalog item of `intervention-type`, product and institution not blank, `date_to >= date_from`, at least one real block of the organization in the caller's scope, Other requires its text and a closed type forbids it (`interventions.py:93-101`). The browser checks the same before sending.
- Errors are `code` + `params` (`validation_error` with field codes, `not_found`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Double click on Save / retry after a timeout | a second identical record is created | I4b (G1) |
| Block outside the caller's scope | refused; scope and the block vector are checked inside one transaction | `test_intervention_other_scope_and_real_block_vector_are_atomic` |
| Catalog or block row locked by another writer | `select_for_update(nowait=True)` → conflict answer, no partial record | `interventions.py:59,66-70` (code read; not replayed) |
| Session expired | 401/403 like any W screen | I23 (403 without permission) |
| Permission removed | W32 hidden from the menu and the scheduling home (`SchedulingHome.tsx:32`); API 403 | I23 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-08 |
|---|---|---|---|
| Backend | `tests/test_geography_decisions_b_33.py` (21; intervention test `test_intervention_other_scope_and_real_block_vector_are_atomic`), `tests/test_geography_decision_policy_b_33.py` (17; `test_b33_defaults_match_documented_decision_and_intervention_roles_only`) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | pass (95/95 combined run) |
| Web | none for W32 (`grep -rln "W32Page\|third-party-interventions" web/src --include=*.test.*` finds nothing); `src/scheduling/scheduling-routes.test.ts` (4) only checks routes | `cd web && npx vitest run src/scheduling/scheduling-routes.test.ts` | 4/4 pass |
| E2E | none for W32 (`web/e2e/catalogs.spec.ts` only opens the catalog page `intervention-type`) | — | — |

## Gaps found in this flow
- **SUP-06-G1:** an intervention cannot be voided or corrected, and a double submit creates a duplicate. `InterventionViewSet` allows only `GET` list and `POST` create (`backend/geography/decisions/views.py:29-33`); the request has no command id (`InterventionRequestSerializer`), so I4b stored two identical rows, and I18–I20 found no detail, void or correction route. This breaks the "nothing is deleted; correct = void with reason" rule (CLAUDE.md) and is the 12-01 audit finding, still open. Blocks integral test: no. Production: yes (a wrong or duplicated record stays forever and would feed the dashboards once G3 exists). Destination: backlog (void with reason + `command_id` idempotency + "Include voided" toggle in W32).
- **SUP-06-G2:** W32 shows the type label in Spanish whatever the language (`web/src/scheduling/use-intervention-columns.tsx:17` reads `label_es`; the API already returns `type_label {es, en}`) and shows blocks only as a count because the API returns block ids (`use-intervention-columns.tsx:33-34`, "API gap"). There is no detail page and no map of the affected blocks. Blocks integral test: no. Production: no. Destination: backlog.
- **SUP-06-G3:** no dashboard shows interventions. No backend analytics code reads `ThirdPartyIntervention`, and no W53/W54/W55 component asks for it; `web/src/dashboards/prevalence/README.md:49-50` says the context "remain[s] #122", but #122 is closed. The design defines W32 as "shown as markers on dashboards" (`docs/web-screens.md:68`). Blocks integral test: no. Production: no (it is context, not a figure). Destination: backlog (intervention markers on W54 prevalence and W53 block drill-down, linked to W32 filtered by block and dates).
- **SUP-06-G4:** the `intervention-type` catalog is an open catalog seeded with "Other (specify)" only (`backend/catalogs/seeds.py:47`; I1), so every record needs free text and nothing can be counted by type (spraying, fogging, larvicide). Admins can add items in W63 (ADM-02). Blocks integral test: no. Production: yes until the types are loaded. Destination: #431 (checklist item: load intervention types in W63 before the run) and owner question below.
- **SUP-06-G5:** W32 has no Vitest and no e2e test, so the screen cannot be COMPLETO-RECORRIDO under the brief's rule even though its API calls work. Blocks integral test: no. Production: no. Destination: #431 (hardening pass: W32 list/create/validation tests).
- **Note:** `ordering=product` is silently ignored (I16), standard DRF behaviour; not a gap.

## Data left on `wbflows`
- Interventions (type Other, cannot be voided): `2d2b7353…` and its duplicate `95e2a1a8…` (blocks Q-MER-01-B1, Q-MER-01-B2, 2026-12-01..03) and `a23d7c2c…` (one block) by `demo-supervisor-2`; `64e739a9…` ("Malation (replay B7)", one block) by `demo-entomologist-2`. All carry "(replay B7)" in product or institution.

## Questions for the owner
- Which intervention types should the catalog offer (spraying, fogging/ULV, larvicide, others)? Today only "Other".
- Which dashboards must show interventions, and as what: a marker on the prevalence line for the affected quadrant, a band over the dates, or a mark on the block map?
- Should the coordinator also see W32 (today 403)?
