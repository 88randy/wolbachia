# INV-01: supply catalog (W8)

- **Roles:** warehouse (W8 `/inventory/supplies`, `/inventory/supplies/$code`: read, create, update); admin (also deactivate, `supply_type.deactivate`); supervisor and entomologist read only.
- **Goal:** the warehouse keeps the catalog of supplies the rest of inventory uses: identity (code, label, unit, piece or lot), safety flags (chemical, insecticide-free storage, expiry), GTIN and, for biological supplies, the protocol (shelf life, ranges, two reading windows, required lot fields, incident type). Every change is a new revision; a supply is retired, never deleted. W10 only offers active supplies.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO. Every W8 call was replayed by API (S1–S7), W8 Vitest passes 5/5 and the backend files pass. One configuration trap: the protocol's incident type chooser offers types that can never open the automatic breach incident (INV-01-G1, see INV-03-G1).

## Diagram

```mermaid
sequenceDiagram
  actor W as Warehouse (W8)
  actor A as Admin
  participant API as /api/v1
  W->>API: GET /supply-types/?search&is_active&is_biological&identity_kind&ordering
  W->>API: GET /supply-types/protocol-incident-type-options/
  W->>API: POST /supply-types/ {code, label, unit, identity_kind, is_biological, flags, gtin, protocol?}
  API-->>W: 201 revision 1
  W->>API: PATCH /supply-types/{id}/ {expected_revision, ...}
  API-->>W: 200 revision 2 (409 inventory_revision_conflict if stale)
  A->>API: POST /supply-types/{id}/deactivate/ {expected_revision}
  API-->>A: 200 is_active false; W10 options (is_active=true) no longer list it
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W8 list | search, facets, sort | `GET /supply-types/` (`inventory-query.ts:76`), facets `is_active`, `is_biological`, `identity_kind`; search code/label/GTIN (`backend/inventory/views.py:176-182`) | server paging and filters; bad facet → 400 `invalid_choice` | 2 | COMPLETO-RECORRIDO (S1) |
| 2 | W8 create | choose protocol incident type | `GET /supply-types/protocol-incident-type-options/` (`inventory-options.ts:31`) | 6 active types | 3 | COMPLETO-RECORRIDO (S2); see G1 |
| 3 | W8 create | save a plain supply | `POST /supply-types/` (`inventory-write.ts:34`) | 201 revision 1, GTIN stored as GTIN-14 | 5 | COMPLETO-RECORRIDO (S3) |
| 4 | W8 create | save a biological supply with protocol | same, with `protocol` | 201 with the retained protocol | INV-02 W10 | COMPLETO-RECORRIDO (S4) |
| 5 | W8 record | edit | `PATCH /supply-types/{id}/` (`inventory-write.ts:33`) | 200 revision 2; stale → 409 | 6 | COMPLETO-RECORRIDO (S5) |
| 6 | W8 record "Deactivate" | retire (admin) | `POST /supply-types/{id}/deactivate/` (`inventory-write.ts:26`, `RetireSupply.tsx:62`) | 200 `is_active: false`; hidden from W10 options | — | COMPLETO-RECORRIDO (S6) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a5/inv01.py`, `inv01b.py` (outside git). Web session users.

- **S1:** list `ordering=-code` → 3 seed supplies (S-MER-WOLB biological, S-MER-PADDLE, S-MER-BAG). `search=PADDLE` → 1. `is_biological=true` → 1. `is_biological=maybe` → 400 `invalid_choice`. `code=S-MER-WOLB` → 1.
- **S2:** incident type options → 6 (`access-denied`, `dog-aggression`, `emergency-accident`, `motorcycle-severe-check`, `other`, `wbf-closure-hold`).
- **S3:** `demo-warehouse` creates `WBF-SUP-AD720` (lot, unit `pair`, GTIN `7501234567893` → stored `07501234567893`) → 201 revision 1. Same code → 400 `duplicate_code`. GTIN `12345` → 400 `invalid`. Unknown field → 400 `unknown_field`. `demo-supervisor` create → 403. `demo-entomologist` create → 403.
- **S4:** biological `WBF-BIO-32FF4` with protocol (120 days from `laid_on`, 20–28 °C, 60–85 %, windows [0,720] [720,1440], required `species`, `strain`, incident type `other`) → 201 (first try 429 `inventory_in_progress`, retried). Overlapping windows → 400 `invalid_reading_windows`. Temperature min > max → 400 `protocol.temperature_max invalid`.
- **S5:** PATCH with `expected_revision: 0` → 409 `inventory_revision_conflict` (`current_revision: 1`). Valid PATCH → 200 revision 2.
- **S6:** `demo-warehouse` deactivate → 403. `demo-admin` deactivate → 200 revision 3, `is_active: false`. A second deactivate with `expected_revision: 3` → 200, same revision (no new version). `is_active=false` lists it; `is_active=true&search=` (the W10 option query) → 0.
- **S7:** entomologist reads the WBF supply (200).

## Lists, states and validations
- Server paging and ordering (`code` alias); search on code, label and GTIN. W10 reads options with `is_active=true` (`inventory-options.ts:36`).
- Strict payload: unknown fields 400. GTIN must be 8, 12, 13 or 14 digits (`backend/inventory/serializers.py:102-109`). Protocol windows: two ordered, non-overlapping minute ranges; ranges min ≤ max; humidity 0–100.
- No invented defaults: nullable flags stay null when not chosen (`supplies/README.md`). A lot of a biological supply with `requires_insecticide_free: null` is blocked by `storage_safety_not_configured` (INV-02).
- There is no reactivation and no delete (README).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two editors | 409 `inventory_revision_conflict`; the form keeps the input and requires an explicit refresh | S5; `supplies.test.tsx` "retirement confirms the opened revision and requires a new explicit confirmation after conflict" |
| Inventory lock busy | 429 `inventory_in_progress`, nothing written; retry the whole request | S4 |
| Unreadable stored protocol | protocol editing locked; explicit protocol-only discard | `supplies.test.tsx` "a conflict refresh with unreadable protocol…" |
| Permission missing | write controls hidden, API 403 | S3, S6; `supplies.test.tsx` "W8 presents the real scoped supply and hides configuration writes without their action" |
| Session expired | drafts kept in memory per user/org; no replay (shared inventory session rule) | `inventory-session.test.tsx` (INV-02) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/inventory/supplies/supplies.test.tsx` (5) | `cd web && npx vitest run src/inventory/supplies` | 5/5 pass |
| Backend | `test_supply_gtin.py`, `test_supply_metadata_332.py`, `test_inventory_b_08.py` | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (one run of 15 files for agent a5: 264 passed) |
| E2E | `web/e2e/w-08.spec.ts` exists; not run here | — | — |

## Gaps found in this flow
- **INV-01-G1:** the protocol incident type chooser lists every active type (`backend/inventory/option_selectors.py:142-158`), but the automatic breach incident only accepts a type with `report_evidence_min == 0` and `blocker_kinds == ["lot_dispatch"]` (`backend/incidents/automatic.py:96-104`), and the incident type API cannot even create such a type (INV-03-G1). Any choice saves fine and silently never opens an incident. Blocks integral test: yes if the script includes a breach (see INV-03). Blocks production: yes. Destination: #431 checklist (with INV-03-G1).
- **INV-01-G2:** deactivation is admin-only (`supply_type.deactivate` not in the warehouse profile, `docs/flows/inventory.md` roles table), while the warehouse creates and edits. Blocks: no / no. Destination: owner question below.

## Data left on `wbflows`
- Supply `WBF-SUP-AD720` (revision 3, deactivated).
- Supply `WBF-BIO-32FF4` (biological, protocol `WBF protocol`, incident type `other`), used by INV-03 and INV-11.

## Questions for the owner
1. Who retires a supply: only the admin (today) or also the warehouse?
2. Should a retired supply be reactivable, or is a new code always required?
