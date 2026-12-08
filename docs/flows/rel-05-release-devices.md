# Flow REL-05: release devices (W47): register in bulk, change status, read by status

- **Roles:** the spec names warehouse and coordinator (`docs/web-screens.md:83`). In the code, reading needs `release.read` (supervisor, coordinator, regulatory, admin). Registering and changing a status need `permit.manage` (regulatory, admin).
- **Goal:** keep the inventory of release devices (the containers taken to a release point): each one comes from a biological lot and belongs to a quadrant. Its status is active, inactive or retired. The courier's P18 offers only active devices of the permit's quadrant (see [fld-10-record-release.md](fld-10-record-release.md)).
- **Priority:** P2.
- **Status:** PARCIAL.
  - The API for list, search, quadrant filter, bulk registration, status change and the label PDF is COMPLETO-RECORRIDO, with Vitest for the bulk dialog (7/7).
  - The 12-01 finding "no web registration" is fixed: W47 now has bulk registration (#442).
  - Still open: the warehouse cannot open W47 (G1), there is no status filter or count by status (G2), and "conditions" ignore the source lot's state (G3).

## Diagram

```mermaid
sequenceDiagram
  actor R as Regulatory / admin (W47)
  participant API as API
  actor C as Courier (P18)
  R->>API: GET /release-devices/?page&page_size&search&center&quadrant&ordering
  R->>API: GET /lots/?page_size=100 (biological lots with a quadrant)
  R->>API: POST /release-devices/bulk/ {source_lot, quadrant, codes[≤500]}
  API-->>R: 201 devices (all or nothing) / 409 release_device_code_conflict {codes}
  R->>API: POST /release-devices/{id}/status/ {status, reason, expected_revision}
  API-->>R: 200 new revision / 409 revision conflict / 409 release_device_retired
  API-->>C: bootstrap permits[].capture.devices (active devices only)
```

## Steps

| # | Screen | Action | Endpoint (web caller) | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W47 `/releases/devices` (`web/src/releases/devices/W47Page.tsx`) | list, search code, filter center and quadrant, sort code / created | `GET /release-devices/` (`devices-query.ts:43-49`) | rows: code, quadrant, source lot, status, conditions, created | bulk | COMPLETO-RECORRIDO (R1, R2); list UI NO VERIFICADO (only the bulk dialog has Vitest) |
| 2 | W47 "Register devices" (`bulk/BulkDevicesDialog.tsx`) | pick lot (biological with quadrant), paste codes, preview | `GET /lots/?page_size=100` (`bulk-query.ts:12`), `POST /release-devices/bulk/` (`use-bulk-devices.ts:47`) | 3 devices active, revision 1 | status | COMPLETO-RECORRIDO (R3–R6) + Vitest `w-47-bulk.test.tsx` 4/4, `bulk-codes.test.ts` 3/3 |
| 3 | W47 row → `DeviceStatusDialog` | inactive / retired / active with reason | `POST /release-devices/{id}/status/` (`use-device-status.ts:25`) | status row, revision +1 | P18 | COMPLETO-RECORRIDO (R8–R14, S1–S3); dialog UI NO VERIFICADO |
| 4 | (none) | print labels | `GET /release-devices/{id}/labels/` | PDF | — | API COMPLETO-RECORRIDO (R17); no web caller (orphan, `inventory.md` §orphans) |
| 5 | P18 (phone) | choose an active device | bootstrap `permits[].capture.devices` | — | — | COMPLETO-RECORRIDO in FLD-10 (E6) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/b5/rel05.py`, `rel05b.py`. Web sessions `demo-admin`, `demo-regulatory`, `demo-coordinator`, `demo-warehouse`.

- **R1:**
  - The admin list has 6 seed devices RD-MER-01..06, all `active` with revision 1 and center code shown.
  - Coordinator read → 200; warehouse and entomologist → 403.
- **R2:**
  - `search=MER-03` → 1 row, and `quadrant=<Q-MER-03>` → 1 row.
  - `status=retired` is ignored: 6 rows come back, all active (G2).
- **R3:** the web lot query (`/lots/?page_size=100`, filtered to biological lots with a quadrant) finds 8 lots. L-MER-WOLB-03 has lot `status: blocked`.
- **R4:**
  - Coordinator bulk → 403.
  - Duplicate codes → 400 `duplicate_codes`; 501 codes → 400 `max_length`.
  - A lot from another quadrant → 404.
- **R5:** bulk WBF-B5-RD-01..03 from L-MER-WOLB-03 → 201, all `active`, revision 1. The blocked lot did not stop it (G3).
- **R6:**
  - Codes RD-03 (taken) + RD-04 → 409 `release_state_conflict` with `release_device_code_conflict {codes: "WBF-B5-RD-03", count 1}`.
  - RD-04 was not created (all or nothing).
- **R7:** the single `POST /release-devices/` (no web caller) → 201 WBF-B5-RD-05.
- **R8–R11:**
  - Regulatory with a 1-character reason → 400 `void_reason_too_short`.
  - Inactive → 200 revision 2.
  - A stale revision → 409 `release_device_revision_conflict`.
  - The same status again → 200, revision 3 (a no-op change is accepted and audited).
- **R12:** coordinator status change → 403.
- **S1–S3:**
  - RD-02 retired → 200.
  - Reactivating a retired device → 409 `release_device_retired`.
  - The row shows `blocked_by: [release_device_inactive]`.
- **R17:** labels PDF → 200 `application/pdf` for the admin (`release_device.label`); 403 for regulatory.

## Lists, states and validations
- **List (`devices-query.ts:16-41`):** server paging 25; search code; center and quadrant lookups; sort code or created date (default code). No status filter and no "include voided" (devices are never voided, only retired).
- **States:** `active ⇄ inactive → retired` (terminal). Reason is 10 to 1000 characters; `expected_revision` is required.
- **Bulk (`backend/releases/serializers.py:84-96`):** 1–500 unique codes, the quadrant of the source lot, all or nothing; a taken code returns the list of taken codes.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two users change the same device | second gets 409 revision conflict; dialog keeps the reason | R10 |
| A code already exists | whole batch refused, taken codes listed, form kept | R6; Vitest "a taken code shows the codes from the 409 and keeps the form" |
| More than 500 codes | refused before sending | Vitest "more than 500 is refused before sending…" |
| Permission lost (`permit.manage`) | actions hidden | Vitest "a reader without permit.manage does not see the bulk action" |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/releases/devices/bulk/w-47-bulk.test.tsx` (4), `bulk-codes.test.ts` (3) | `cd web && npx vitest run src/releases/devices` | 7/7 pass |
| Backend | `test_permit_api_116.py` (9, incl. `test_bulk_device_registration_is_all_or_nothing_and_scoped`) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | 9/9 pass (part of a 161/161 run) |

## Gaps found in this flow
- **REL-05-G1:** the warehouse cannot open W47, and the coordinator can only read. The spec gives W47 to warehouse and coordinator (`docs/web-screens.md:83`). In the code the route needs `release.read` (`web/src/releases/routes.tsx:51-57`), which the warehouse default lacks (`backend/organizations/defaults.py:276-285`). Writes need `permit.manage`, held only by regulatory and admin. Blocks integral test: yes if the script gives W47 to the warehouse. Production: no (admin and regulatory can do it). Destination: owner question, then #431 (seed change).
- **REL-05-G2:** no status filter and no count by status. The spec asks for "inventory by status". The table config has search, center and quadrant only (`devices-query.ts:21-40`), and the backend ignores `?status=` (`backend/releases/views.py:76-89`, R2). Blocks: no. Destination: backlog.
- **REL-05-G3:** "conditions" show only the device's own state. `blocked_by` is `release_device_inactive` or empty (`backend/releases/serializers.py:277-280`). Devices were registered from lot L-MER-WOLB-03 while that lot was `blocked` (R3, R5), and W47 shows them with no condition. Whether `release.record` refuses a blocked lot is NO VERIFICADO here. Blocks: no. Production: yes if a blocked lot can be released. Destination: owner question.
- **REL-05-G4:** no web caller for the device label PDF (`GET /release-devices/{id}/labels/`, R17), and only the admin holds `release_device.label`. Blocks: no. Destination: #454 (label lifecycle) as a checklist item.
- **REL-05-G5:** the W47 list and status dialog have no Vitest test (only the bulk dialog does). Blocks: no. Destination: #431 (hardening pass).

## Questions for the owner
- Who registers release devices and changes their status: warehouse, coordinator, regulatory? Today only regulatory and admin can.
- Must a device whose source lot is blocked (W18 condition) show as blocked in W47 and be hidden from the phone?
- Can a retired device ever be reactivated? Today it cannot.

## Data left on `wbflows`
- Devices from lot L-MER-WOLB-03, quadrant Q-MER-03:
  - WBF-B5-RD-01: active, revision 4 (inactive, inactive, active).
  - WBF-B5-RD-02: retired.
  - WBF-B5-RD-03: active.
  - WBF-B5-RD-05: active, created by the single POST.
