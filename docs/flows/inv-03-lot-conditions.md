# INV-03: lot conditions and blocking (W18)

- **Roles:** warehouse, supervisor and entomologist (W18 `/inventory/lots/$code/conditions`; `lot.read` to see, `condition.create` to capture); supervisor or coordinator would close the breach incident (W7, `incident.close`).
- **Goal:** a biological lot is dispatchable only when today's reading windows are complete and no reading broke the protocol ranges. An out-of-range reading blocks the lot everywhere (`condition_breach`), opens an automatic incident, and the lot is released only when that incident is closed. Normal later readings never clear a breach.
- **Priority:** P2.
- **Status:** ROTO. Readings, slots, validations, the breach hold and W9 filtering are COMPLETO-RECORRIDO (C1–C9) and W18 Vitest passes 16/16. The release path does not exist: no automatic incident can ever be created, so a breached lot stays blocked forever with no action to clear it (INV-03-G1).

## Diagram

```mermaid
sequenceDiagram
  actor W as Warehouse / entomologist (W18)
  participant API as /api/v1
  participant B as Celery beat (recover_condition_incidents, 60 s)
  actor S as Supervisor (W7)
  W->>API: GET /lots/?code (resolve), GET /lots/{id}/condition-status/
  W->>API: POST /lots/{id}/conditions/ {device_time+offset, temperature_c, humidity_pct}
  API-->>W: 201 reading (slot 0/1, evaluation normal|breach)
  Note over API: two windows complete and no breach -> available
  W->>API: POST reading out of range
  API-->>W: 201 evaluation breach -> blocked_by condition_breach
  B->>API: link breach to an automatic incident (type from protocol)
  Note over B: needs type with blocker_kinds [lot_dispatch]: none exists, none can be created (G1)
  S--xAPI: POST /incidents/{id}/close/ (never reachable)
  W->>API: GET /lots/{id}/conditions/?ordering&evaluation (history, chart)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W18 | open by lot code | `GET /lots/?code` (`condition-queries.ts:34`), `GET /lots/{id}/condition-status/` (`:53`) | slots, protocol, `blocked_by`, `can_create_condition` | 2 | COMPLETO-RECORRIDO (C2) |
| 2 | W18 capture | reading per window | `POST /lots/{id}/conditions/` (`run-condition-capture.ts:53`) | slot 0 then 1 complete → `available` | INV-06 | COMPLETO-RECORRIDO (C4, C5) |
| 3 | W18 capture | invalid input | same | future, humidity > 100 refused; same instant with other values → 409 | — | COMPLETO-RECORRIDO (C3, C4) |
| 4 | W18 capture | out-of-range reading | same | `evaluation: breach`, lot `blocked` by `condition_breach` | 5 | COMPLETO-RECORRIDO (C6) |
| 5 | (system) | automatic incident for the breach | beat `recover_condition_incidents` → `_link_incident` (`backend/inventory/conditions.py:184-210`) | none created; `blocking_incidents: []` | 6 | ROTO (C7, C10; G1) |
| 6 | W7 | close the incident with evidence → lot released | `POST /incidents/{id}/close/` | unreachable | — | ROTO (G1) |
| 7 | W18 history, W9 | history, chart, filter blocked lots | `GET /lots/{id}/conditions/?ordering&evaluation` (`condition-queries.ts:72`); `GET /lots/?blocked_by=condition_breach` | 5 readings, breach filter 1; W9 lists the lot | — | COMPLETO-RECORRIDO (C9) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a5/inv03.py`, `inv03b.py`, `orm_types.py` (read-only ORM). Supply `WBF-BIO-32FF4` from INV-01 (20–28 °C, 60–85 %, windows [0,720] [720,1440], incident type `other`). Organization timezone `America/Merida`.

- **C1:** `demo-warehouse` creates lot `WBF-L-A5737D` complete (LOC-MER-01, 20 eggs) → 201 `blocked` by `condition_slot_missing` only, expiry 2027-04-04.
- **C2:** status → both slots incomplete, `is_protocol_configured: true`, `can_create_condition: true`.
- **C3:** future instant → 400 `device_time_in_future`; humidity 101 → 400 `max_value`. A naive instant without offset (`…T08:02:00`) → **201**, stored as 08:02 UTC (G2).
- **C4:** 08:05 local, 24.5 °C → 201 slot 0. Exact replay → 201 same id. Same instant, 25 °C → 409 `inventory_identity_conflict`. Status: slot 0 complete, still blocked.
- **C5:** `demo-entomologist` reads 13:10 local, 23 °C → 201 slot 1. Status → `available`, `blocked_by: []`.
- **C6:** 15:30 local, 33.5 °C → 201 `evaluation: breach`. Status → `blocked`, `condition_breach`.
- **C7:** after 90 s of polling (beat runs every 60 s), `blocking_incidents: []` for warehouse and supervisor. ORM: 1 `ConditionBreach`, 0 `ConditionIncidentLink`.
- **C8:** a normal reading at 16:00 → 201; lot still `blocked` by `condition_breach` (by design).
- **C9:** `GET /lots/?blocked_by=condition_breach&search=WBF-L-A5737D` → 1. History `ordering=-device_time` → 5 readings with evaluations; `evaluation=breach` → 1.
- **C10:** ORM read of the latest incident types: none has `blocker_kinds == ["lot_dispatch"]` (two have `quadrant_closure`, the rest none). `demo-admin` `POST /incident-types/` with `blocker_kinds: ["lot_dispatch"]` → 400 `blocker_kinds.0 invalid_choice`. Admin `condition-status` → still blocked, no incident.

## Lists, states and validations
- History: server paging (25), ordering, date/evaluation filters in the URL; the chart shows the same page (`conditions/README.md`).
- Slots are distinct windows of the organization-local day; a duplicate reading cannot fill the other slot. Readings are immutable; there is no void.
- `blocked_by` reasons: `condition_slot_missing`, `condition_breach`, `storage_safety_not_configured`, `insecticide_free_required`, `protocol_not_configured`, `lot_expired`, `transfer_discrepancy_hold` (`backend/inventory/policy.py:60-100`). Each W9 row shows `unblocked_by_role`; for `condition_breach` it says `warehouse`, but the warehouse has no action that clears it.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Lost reply | exact replay of the same instant and values returns the original reading | C4 |
| Two people capture the same instant with different values | 409 `inventory_identity_conflict` | C4 |
| Ambiguous result in the browser | capture frozen until manual history review; no replay after reauth | `conditions.test.tsx` "retains a reauthenticated draft and prevents an old capture from releasing a newer attempt" |
| Permission missing at that site | capture hidden; status still readable | `conditions.test.tsx` "hides capture when the exact target denies…" |
| Center changed while loading | old results dropped | `conditions.test.tsx` "clears old results and ignores a late response…" |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/inventory/conditions/conditions.test.tsx`, `condition-chart.test.ts`, `condition-instant.test.ts` | `cd web && npx vitest run src/inventory/conditions` | 16/16 pass |
| Backend | `test_inventory_condition_status.py`, `test_inventory_b_08.py` | pytest in `wbflows-api-1`, DB `wbf_a` | all pass (264 passed in the 15-file run). The tests build the `lot_dispatch` type through the service, bypassing the API (`backend/tests/inventory_support.py:158`), so they cannot see G1. |

## Gaps found in this flow
- **INV-03-G1:** a condition breach can never be released. The lot stays blocked while any breach has no closed linked incident (`backend/inventory/selectors.py:120-131`). The link needs an incident type with zero report evidence and `blocker_kinds == ["lot_dispatch"]` (`backend/incidents/automatic.py:96-104`); otherwise `_link_incident` returns nothing and the beat retries forever (`backend/inventory/conditions.py:189-203`). No such type exists in demo and the API refuses to create one: `blocker_kinds` accepts only `dispatch` and `quadrant_closure` (`backend/incidents/serializers.py:434-436`). There is no reading void or manual release. Blocks integral test: yes (any breach step dead-ends). Blocks production: yes (one bad thermometer reading strands the lot; only a write-off remains, INV-11). Destination: #431 checklist (accept `lot_dispatch` in the type API/W64 or seed a "condition breach" type, and filter the W8 chooser to eligible types, INV-01-G1).
- **INV-03-G2:** `POST /lots/{id}/conditions/` accepts an instant without UTC offset and stores it as UTC (C3), although the contract asks for an explicit offset (`conditions/README.md`); `ConditionWriteSerializer.device_time` is a plain `DateTimeField` (`backend/inventory/serializers.py:211-212`). The web always sends an offset, so W18 is unaffected. Blocks: no / no. Destination: backlog.

## Data left on `wbflows`
- Lot `WBF-L-A5737D` (supply `WBF-BIO-32FF4`, LOC-MER-01, 20 eggs): 5 readings today, one breach at 33.5 °C; permanently `blocked` by `condition_breach`. Used again by INV-11 (write-off then void, stock back to 20).

## Questions for the owner
1. After a temperature breach, who releases the lot and how: closing an automatic incident (current design), a manual release with reason, or only a write-off?
2. Should a breach always open an incident, and with which type (severity, owner chain, close evidence)?
