# INV-04: storage locations (W11)

- **Roles:**
  - create and edit: warehouse and admin (`location.create`, `location.update`);
  - read: also supervisor and entomologist (`location.read`);
  - coordinator, promoter and government: 403.
- **Goal:** register the places that hold stock (code, name, kind, center, optional quadrant, responsible person, map point) and their "insecticide-free" flag; see them on a map and a list; open one to see its stock and its signed movements. Biological lots that need an insecticide-free place stay blocked until the flag is `true` (`backend/inventory/policy.py:93-103`).
- **Priority:** P3.
- **Status:** COMPLETO-RECORRIDO. API replay L0–S4 and P covers list, filters, create, edit, conflicts, stock and movements; Vitest 16/16 for the W11 files. The map itself was not seen in a browser (no browser in this run); its parity with the table and the WebGL fallback are COMPLETO-AUTO. No retire action exists (INV-04-G1).

## Diagram

```mermaid
sequenceDiagram
  actor W as Warehouse / Admin (W11)
  participant API as API
  W->>API: GET /locations/?page&center&kind&is_insecticide_free&search&ordering
  W->>API: GET /locations/placement-options/?center&action=location.create
  W->>API: GET /locations/owner-options/?center&quadrant (create) or ?location (edit)
  W->>API: POST /locations/ {code, name, kind, center_id, quadrant_id, owner_id, geometry, is_insecticide_free, expected_revision 0}
  API-->>W: 201 revision 1 / 400 duplicate_code, invalid_geometry / 404 unknown owner or center
  W->>API: PATCH /locations/{id}/ {..., expected_revision}
  API-->>W: 200 revision n+1 / 409 inventory_revision_conflict / 409 inventory_identity_conflict
  W->>API: GET /locations/{id}/stock/ and /movements/ (record page)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W11 `/inventory/locations` (`W11Page.tsx` → `InventoryResourcePage kind="locations"`) | list + map, filters search, center, kind, insecticide-free | `GET /locations/` (`web/src/inventory/inventory-query.ts:91`; filters `inventory-table.ts:117-128`) | server page; map draws the same page (`InventoryList.tsx:90`) | create / record | COMPLETO-RECORRIDO (L0, L1) + Vitest map 2/2, pins 6/6, popup 5/5 |
| 2 | W11 "New location" | pick center, then placement (center only or a quadrant), then owner | `GET /locations/placement-options/`, `GET /locations/owner-options/` (`inventory-options.ts:32-42`) | 7 placement choices (center only + 6 quadrants); 6 eligible owners | save | COMPLETO-RECORRIDO (O1, O2) |
| 3 | W11 form (`LocationFields.tsx`, `location-schema.ts`) | code, name, kind, point on the map, flag (unknown allowed) | `POST /locations/` (`inventory-write.ts:35-38`) | revision 1, flag `null` = "not configured" | record | COMPLETO-RECORRIDO (C1–C7) + Vitest `locations.test.tsx` |
| 4 | W11 record `/inventory/locations/$code` | edit name, owner, flag; code, center and quadrant are locked | `PATCH /locations/{id}/` with `expected_revision` | new revision; stale revision → 409 | — | COMPLETO-RECORRIDO (U1–U5) |
| 5 | W11 record, stock section (`InventoryRecord.tsx:81-90`, `LocationStock.tsx`) | stock per lot/piece; each quantity links to its movements | `GET /locations/{id}/stock/`, `GET /locations/{id}/movements/` (`inventory-query.ts:182-202`) | 5 stock rows, 21 movements at LOC-MER-01 | lot record | COMPLETO-RECORRIDO (S1–S4) + Vitest "a physical stock quantity links to actual server-filtered legs" |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a8/inv04.py` (outside git). Web sessions `demo-warehouse`, `demo-admin`, `demo-supervisor`, `demo-entomologist`, `demo-coordinator`, `demo-government`, `demo-promoter`.

- **L0:** warehouse lists 7 locations (LOC-MER-01..07), all `kind=warehouse`, `is_insecticide_free=true`.
- **L1 (filters):** `search=LOC-MER-0` 7; `kind=warehouse` 7, `center` 0, `biofactory` 0; `is_insecticide_free=true` 7, `false` 0; `center=C-DEMO-01` 4; `code=LOC-MER-01` 1; `ordering=-code` works. `ordering=name` → 400 `invalid` (only `code`, `created_at`); `kind=bogus` → 400 `invalid_choice`.
- **O1–O2:** placement options for C-DEMO-01 → 7 (`center_only` + Q-MER-01..06). Owner options for Q-MER-01 → 6 people with `location.read` in that scope (no government member, `option_selectors.py:82-112`).
- **C1:** `WBF-A8-LOC-D93D` (C-DEMO-01, Q-MER-01, kind warehouse, flag `null`) → 201 revision 1, owner label returned.
- **C2–C7:** same code again → 400 `duplicate_code`; longitude -200 → 400 `invalid_geometry`; unknown owner → 404; `kind=lab` → 400 `invalid_choice`; extra field → 400 `unknown_field`; unknown center → 404.
- **U1–U5:** PATCH name + flag `true` with revision 1 → 200 revision 2; same revision again → 409 `inventory_revision_conflict` (current 2, unblocked by `warehouse`); a changed code → 409 `inventory_identity_conflict`; no `expected_revision` → 400 `required`; partial PATCH of the name only → 200 revision 3.
- **S0–S4:** the new location has 0 stock rows. LOC-MER-01: 5 stock rows (e.g. L-MER-BAG 330 pieces with 7 source operations), 21 movements (latest a `write_off_void` leg). Movement filter `lot_code=WBF-L-03093F` → 5. `ordering=-quantity` on stock → 400; the stock `lot` facet takes a UUID (`lot=WBF` → 400); the web resolves codes to UUIDs first (`inventory-query.ts:40-66`).
- **P (access):** supervisor and entomologist list 200, create 403; admin list 200, create 201 (`WBF-A8-ACC`); coordinator, government and promoter list 403.

## Lists, states and validations
- **List:** server paging (25), facets `center`, `kind`, `is_insecticide_free`, search on code and name, code lookup, ordering `code|created_at` (`backend/inventory/views.py:221-242`). Columns: code, name, owner, coordinates, kind, insecticide-free (yes / no / "not configured") (`use-inventory-columns.tsx:110-142`). No "include voided": locations are never voided.
- **Map:** same accepted page as the table, pins cluster by zoom, one popup at a time, Esc returns focus; without WebGL the table and coordinates stay usable (`locations/README.md`).
- **Form rules:** code ≤ 50 and unique per organization, immutable after create; name ≤ 200; WGS84 point required (empty coordinates fail before conversion, `location-schema.ts:16-18`); owner must be an active member whose scope can read the place; center and quadrant fixed after create; strict payload.
- **States:** a location has revisions only. The flag has three values; `null` blocks biological lots with `storage_safety_not_configured` / `insecticide_free_required` downstream.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two people edit the same location | second gets 409 `inventory_revision_conflict`, input kept | U2; `inventory-session.test.tsx` (INV-02) |
| Response lost on save | reconciles only an equivalent saved point, no replay | Vitest "a lost location write reconciles only equivalent submitted coordinates, without replay" |
| No WebGL / map fails | table and coordinates stay usable | Vitest "missing WebGL leaves the scoped table and coordinates usable" |
| Session expired or permission revoked | shared inventory session guard retires drafts | `inventory-session.test.tsx` (cited in INV-02) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/inventory/locations/locations.test.tsx` (3), `location-pins.test.ts` (6), `location-popup.test.tsx` (5), `src/inventory/inventory-map.test.tsx` (2) | `cd web && npx vitest run src/inventory/locations src/inventory/inventory-map.test.tsx` | 16/16 pass (part of a 52/52 run with FLT-02 and POR-02 files) |
| Backend | `test_inventory_b_08.py` (HTTP masters, default deny, foreign org/center/quadrant), `test_inventory_read_contract.py` | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | 44/44 + 20/20 pass (part of a 124/124 run of 6 files with LAB-09, LAB-10, FLT-02, POR-02) |

## Gaps found in this flow
- **INV-04-G1:** a location cannot be retired. There is no deactivate endpoint or field (`backend/inventory/views.py:224-234` has only list, retrieve, create, partial_update, stock, movements, options), so a place that closes stays in every placement and owner list. Blocks integral test: no. Production: no (it can be renamed). Destination: backlog (owner question).
- **INV-04-G2:** the coordinator cannot open W11 (403, P), and the spec lists only ADM and ALM, so this is by design; supervisor and entomologist can read. No gap; noted for the #431 role script.
- **Note for #431:** biological lots need a location with the flag `true`. New locations start as "not configured" (`null`) unless the form sets the flag.

## Questions for the owner
1. When a storage place closes, should it be retired (hidden from new placements, history kept)?
2. Should the coordinator see storage places and their stock?

## Data left on `wbflows`
- Location `WBF-A8-LOC-D93D` (C-DEMO-01, Q-MER-01, revision 3, name "WBF A8 partial", flag `true`, owner Ada Admin, no stock).
- Location `WBF-A8-ACC` (created by `demo-admin` in the access check, revision 1, flag `null`, no stock).
