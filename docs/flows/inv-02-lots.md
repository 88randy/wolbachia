# INV-02: lots and new biological lot (W9, W10)

- **Roles:** warehouse (W10 create and complete; W9 list). Supervisor and admin also hold `lot.create` / `lot.update`. Entomologist reads.
- **Goal:** the warehouse registers a biological lot, possibly incomplete (draft, not dispatchable), completes it, records the day's condition readings (W18) and sees it in W9 as available for dispatch. First step of journey R1 (`docs/web-screens.md`).
- **Priority:** P1.
- **Status:** PARCIAL. The path "create with a location → complete → two readings → available" is COMPLETO-RECORRIDO (M1–M5) and COMPLETO-AUTO (Vitest, pytest). A draft saved without a location can never be completed (INV-02-G1).

## Diagram

```mermaid
sequenceDiagram
  actor W as Warehouse (W10 / W9)
  participant API as API
  W->>API: GET /locations/placement-options/?center&action=lot.create
  W->>API: POST /lots/ {code, supply_id, initial_location_id?, quantity?, ...}
  API-->>W: 201 status draft, missing_fields[], blocked_by[]
  W->>API: PATCH /lots/{id}/ {expected_revision, remaining fields}
  API-->>W: 200 status blocked (condition_slot_missing), admission created, quantity locked
  W->>API: POST /lots/{id}/conditions/ x2 (W18, one per reading window)
  API-->>W: lot status available
  W->>API: GET /lots/?status&blocked_by&expiry_before&search&ordering (W9)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W10 `/inventory/lots/new` | choose center and placement | `GET /locations/placement-options/?center&action=lot.create` (`inventory-options.ts:33,41-42`) | 5 choices: `center_only_draft` + 4 locations of the center | save | COMPLETO-RECORRIDO (M0) |
| 2 | W10 | save with location and quantity, biology data missing | `POST /lots/` (`inventory-write.ts:41`) | 201 `draft`, `missing_fields` [provenance, expiry, …], `blocked_by` [`condition_slot_missing`]; no admission, no stock | complete | COMPLETO-RECORRIDO (M1) |
| 3 | W10 record | complete the biology fields | `PATCH /lots/{id}/` with `expected_revision` | 200 `blocked`, `missing_fields: []`, admission created, expiry derived from `laid_on` + protocol shelf life (2027-04-06) | W18 | COMPLETO-RECORRIDO (M2) |
| 4 | W10 record | edit with an old revision; change quantity after admission | `PATCH /lots/{id}/` | 409 `inventory_revision_conflict` (current 2); 409 `inventory_has_dependents` | — | COMPLETO-RECORRIDO (M2b, M2c) |
| 5 | W18 `/inventory/lots/$code/conditions` | one reading per protocol window (0–12 h, 12–24 h) | `POST /lots/{id}/conditions/` | after one: still `blocked`; after both: `available`, `blocked_by: []` | W9, W12 | COMPLETO-RECORRIDO (M3, M4); INV-03 owns W18 |
| 6 | W9 `/inventory/lots` | filter and search | `GET /lots/?status=… &blocked_by=… &expiry_before=… &search=… &ordering=-expiry` | server filters; `status=bogus` → 400 `invalid_choice` | W10 record, W19 | COMPLETO-RECORRIDO (L3) |
| 7 | W10 | save a center-only draft (no location), then complete it | `POST /lots/` then `PATCH /lots/{id}/ {initial_location_id}` | create 201 `draft`; update placement options offer only `center_only_draft`; PATCH with a location → **404** | — | ROTO (L1, L2; INV-02-G1) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a3/r1a.py`, `r1a2.py`, `r1b.py` (outside git). User `demo-warehouse` (web session), supply `S-MER-WOLB` (biological, `requires_insecticide_free`, protocol `demo-protocol`, windows `[0,720] [720,1440]`), location `LOC-MER-01`.

- **L1:** `POST /lots/ {code, supply_id, center_id}` → 201 `draft`, 9 missing fields, blockers `insecticide_free_required`, `condition_slot_missing`. The same code again → 400 `duplicate_code`. `expiry_date` and `expires_at` together → 400. `demo-supervisor` can also create a lot (201).
- **L2:** `PATCH` with `initial_location_id = LOC-MER-01` → 404. `GET /locations/placement-options/?lot=<id>` → one choice, `center_only_draft`. PATCH of `quantity` or `laid_on` alone → 200 (revision 3, 4), still `draft` with `initial_location_id` missing.
- **M1–M2:** lot `WBF-L-03093F` created with `LOC-MER-01` and quantity 30 → `draft`; PATCH with species, strain, generation, provenance, `laid_on`, estimated count → `blocked` by `condition_slot_missing` only, `admission_id` set.
- **M3–M4:** reading at 08:05 local → still `blocked`; reading at 14:05 → `available`, expiry `2027-04-06T06:00:00Z`.
- **L3 (W9):** `status=blocked` 5 rows, `blocked_by=condition_slot_missing` 7, `expiry_before=2027-05-06` 6, `status=draft` 2 (both WBF drafts), `search=` exact prefix 2, `ordering=-expiry` works.

## Lists, states and validations
- **W9:** server paging, ordering `code|expiry|created_at`, facets `supply`, `location`, `center`, `status`, `expiry_from/_before` (instant or date), `blocked_by`; search `lot__code`, `provenance` (`backend/inventory/views.py:357-369`). The design's "expires soon" is the `expiry_before` facet. Blocked rows carry the reason and the role that unblocks it (`unblocked_by_role`).
- **W10:** draft is saved without stock; admission happens on the save that completes the lot and then locks quantity and location. Every write carries `expected_revision`; a 409 keeps the input for explicit review (`lots/lots.test.tsx`).
- **Server:** strict payload; quadrant is derived from the location, never sent (`LotWriteSerializer`, `inventory/serializers.py:157-193`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Stale revision | 409 `inventory_revision_conflict`, input kept | M2b; `lots.test.tsx` |
| Lost response | exact command retained; reconciliation compares sent fields and the original revision; no automatic replay | `inventory/README.md`; `inventory-session.test.tsx` |
| Session expired / reauth | drafts stay in user/organization memory; no POST/PATCH replay | `inventory-session.test.tsx` |
| Permission revoked | the draft for that action is retired | `inventory-session.test.tsx` |
| Lot already admitted | quantity/location edits → 409 `inventory_has_dependents` | M2c |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/inventory/lots/lots.test.tsx` (7), `lot-scan-fill.test.ts` (3); `src/inventory/conditions/*` (16) | `cd web && npx vitest run src/inventory/lots src/inventory/conditions …` | 26/26 pass (part of a 237/237 run) |
| Backend | `test_inventory_b_08.py`, `test_inventory_condition_status.py` | pytest in `wbflows-api-1`, DB `wbf_a` | 279/279 pass (shared run of 13 files, listed in INV-06) |

## Gaps found in this flow
- **INV-02-G1:** a lot saved as a center-only draft can never get a location. The draft has `quadrant = null`; every location of center `d2d2…` has a quadrant, and `_bind_lot_references` returns 404 when the location's center/quadrant pair differs from the lot's (`backend/inventory/services.py:150-159`). Update placement options only offer `center_only_draft` (`backend/inventory/option_selectors.py:168`). There is no lot void, so the draft stays in W9 forever. Blocks integral test: no (the script must pick a location on create). Blocks production: yes (dead drafts from a normal W10 path). Destination: #431 (script note) + backlog (allow placement of a center-only draft, or hide "save without location" for supplies that need custody).
- **INV-02-G2:** no void or cancel for an abandoned draft lot (`inventory/README.md`: "no invented reactivation or void action"). Blocks: no / no. Destination: backlog (owner question).
- **Note for #431:** a biological lot is `available` only after both readings of the day. The script must record two W18 readings in different windows before W12 or W15.

## Data left on `wbflows`
- Lots `WBF-L-5F141C` (center-only draft, cannot be completed), `WBF-L-5F141CS` (draft by `demo-supervisor`), `WBF-L-03093F` (admitted 30; stock after INV-06/07: 8 at LOC-MER-01, 7 held at LOC-MER-07, 5 in transit, 6 at LOC-MER-02).
- Condition readings for today: 2 on `WBF-L-5F141C`, 2 per location (LOC-MER-01, LOC-MER-07, LOC-MER-02) on `WBF-L-03093F`.

## Questions for the owner
1. Should W10 allow saving a biological lot without a location at all, or must the location be chosen first?
2. Should an abandoned draft lot be voidable (with reason), so it leaves W9?
