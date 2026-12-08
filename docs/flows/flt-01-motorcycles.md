# Flow FLT-01: motorcycle registry (W20 list, W21 record)

- **Roles:**
  - reading: supervisor and admin (`motorcycle.read`);
  - create, void and edit: admin only (`motorcycle.manage`).
  - The coordinator cannot open W20 (403).
- **Goal:** register the fleet (code, plate, center), see each motorcycle's state and metrics (km, next service, fuel efficiency), and void a motorcycle registered by mistake. The phone uses the fleet catalog for shift open and motorcycle change (see [fld-12-fuel-load.md](fld-12-fuel-load.md)).
- **Priority:** P2.
- **Status:** PARCIAL.
  - Working (API COMPLETO-RECORRIDO + Vitest 53/53):
    - list, filters, create, void with a reason;
    - W21 record with metrics and its services, letters and incidents tabs.
  - Missing:
    - W20 lacks the km, next service and efficiency columns (G1);
    - plate and center cannot be edited from the web (G2);
    - the coordinator has no read access (G3).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W20/W21)
  participant API as API
  actor C as Courier (phone)
  A->>API: GET /motorcycles/?page&center&code&is_blocked&include_voided&ordering
  A->>API: POST /motorcycles/ {code, plate, center}
  API-->>A: 201 / 400 duplicate_code
  A->>API: GET /motorcycles/{id}/ (+ metrics, uses, services, letters, incidents)
  A->>API: POST /motorcycles/{id}/void/ {reason_code, reason_text, expected_revision}
  API-->>A: 200 / 409 motorcycle_in_use / 409 already_voided
  API-->>C: fleet catalog (is_blocked, active only)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W20 `/fleet/motorcycles` | list, filter center, code, blocked; sort; include voided | `GET /motorcycles/` | rows: code, plate, status, center, created (`use-fleet-columns.tsx:14-36`) | create / W21 | COMPLETO-RECORRIDO (F1, F2) + Vitest W20 13/13 |
| 2 | W20 "New motorcycle" | code, plate, center | `POST /motorcycles/` | active motorcycle | W21 | COMPLETO-RECORRIDO (F3, F4) + Vitest create 1/1 |
| 3 | W21 `/fleet/motorcycles/<code>` | header + metrics, uses, services, letters, incidents tabs | `GET /motorcycles/{id}/` and tab endpoints | read | void | COMPLETO-RECORRIDO (F6, F7) + Vitest W21 20/20 |
| 4 | W21 "Void" | catalog reason (+ text for Other) | `POST /motorcycles/{id}/void/` | voided, hidden by default | — | COMPLETO-RECORRIDO (F8–F10) + Vitest actions 11/11 |
| 5 | (none) | edit plate or center | `PATCH /motorcycles/{id}/` | new revision | — | API only (F5); no web form (G2) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/b5/flt01.py`. Web sessions `demo-admin`, `demo-supervisor-2`, `demo-coordinator`.

- **F1 (access):**
  - Supervisor-2 reads 6 motorcycles (M-DEMO-01..06); the coordinator gets 403.
  - Supervisor create → 403, void → 403.
- **F2:** filters `center`, `code`, `is_blocked=true|false` and `ordering=code|-created_at` work.
- **F3:** the admin creates WBF-B5-M1 and WBF-B5-M2 in C-DEMO-01 → 201.
- **F4:** duplicate code → 400 `duplicate_code`; empty code → 400 `blank`.
- **F5:** `PATCH` plate → 200; `PATCH` code → 400 `immutable_code`.
- **F6:** M-DEMO-06 metrics: `next_service_due_date` 2027-02-15, efficiency 34.8 km/L (`ok`); 37 uses.
- **F7:** services, letters and incidents tabs return 200 with paging.
- **F8:**
  - Void WBF-B5-M2 with a catalog reason and text "x" → 200. This is by design: the minimum length applies only to "Other" (`backend/core/void_reason.py`).
  - A second void → 409 `already_voided`.
  - The voided row is hidden by default and shown with `include_voided=true`.
- **F9:** void M-DEMO-03 (in an open shift) → 409 `motorcycle_in_use`.
- **F10:** all 6 demo motorcycles are in open shifts (JOR-0274..0276 and others), so no demo motorcycle can be voided today.

## Lists, states and validations
- **W20:**
  - server paging; filters center, code, blocked; sort code / created;
  - "Include voided" toggle;
  - a limitations note `fleet.page.gaps` says which spec columns are not there yet (`fleet-table.ts`).
- **States:** active → voided (terminal). A blocked motorcycle (`is_blocked`, severe check) is a separate flag: see [flt-03-services-safety-hold.md](flt-03-services-safety-hold.md).
- **Rules:**
  - code is unique per organization and immutable;
  - void needs a reason code and `expected_revision`;
  - a motorcycle in an open shift cannot be voided.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Void while a courier uses it | 409 `motorcycle_in_use`, dialog shows the reason | F9; Vitest actions |
| Two admins void at once | second gets 409 (`already_voided` / revision) | F8; `test_motorcycle_api.py` |
| Session lost | shared session guard | Vitest session 8/8 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/fleet/**` (W20 13, W21 20, actions 11, session 8, create 1) | `cd web && npx vitest run src/fleet` | 53/53 pass |
| Backend | `test_motorcycle_api.py` (24), `test_motorcycle_services.py` (12), `test_fleet_b_05.py` (12) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | 48/48 pass (part of a 161/161 run) |

## Gaps found in this flow
- **FLT-01-G1:** W20 lacks the spec's operational columns. Km, next service and efficiency appear only in W21. The list has code, plate, status, center and created (`web/src/fleet/use-fleet-columns.tsx:14-36`), and the screen says so through `fleet.page.gaps`. Blocks: no. Destination: backlog.
- **FLT-01-G2:** no web form to edit plate or center. The API accepts `PATCH` (F5), but no screen calls it. Blocks integral test: no. Production: no (it can be voided and created again only when the motorcycle is out of a shift). Destination: backlog.
- **FLT-01-G3:** the coordinator has no `motorcycle.read` (403 on W20, F1). Blocks: no. Destination: owner question, then #431 (seed).
- **FLT-01-G4:** W21 lists responsibility letters and can void them, but has no create form. That belongs to FLT-02. Blocks: no here. Destination: see FLT-02.

## Questions for the owner
- Must the coordinator see the fleet (W20/W21)?
- Which columns matter most in the W20 list: km, next service, efficiency, current courier?
- Can a motorcycle change center, or does moving it mean void and register again?

## Data left on `wbflows`
- WBF-B5-M1 (C-DEMO-01): active; used later by FLT-03 (safety hold, now cleared).
- WBF-B5-M2 (C-DEMO-01): voided.
