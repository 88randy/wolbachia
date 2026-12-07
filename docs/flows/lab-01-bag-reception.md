# Flow LAB-01: bag reception in the laboratory (W34)

- **Roles:** entomologist (web W34 `/lab/bags`); admin (reception incident policy, API only); supervisor (receives the incident in W6/W7). Upstream: courier check ([ovitrap-check.md](ovitrap-check.md)), which creates the bag.
- **Goal:** each physical bag is scanned once and gets a receipt. A no-paddle reading gets its own receipt with no bag. A bag that does not arrive ("missing") or whose reading was voided ("no reading") keeps a discrepancy that opens an incident for the supervisor.
- **Priority:** P1.
- **Status:** PARCIAL. Every W34 call is COMPLETO-RECORRIDO, and `reception.test.tsx` passes 11/11. The discrepancy → incident step works only after an admin sets the reception incident policy. That policy has no screen and no seed (G1). On `wbflows` I set it through the API to prove the step.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P14)
  actor E as Entomologist (W34)
  participant API as /api/v1
  actor A as Admin (no UI)
  actor S as Supervisor (W6/W7)
  C->>API: sync ovitrap.check (bag code) -> Reading + Bag (lab status expected)
  E->>API: GET /bags/?lab_status=expected, /lab-receptions/?kind=bag|no_paddle, /lab-reception-discrepancies/
  E->>API: POST /bags/receive/ {code, command_id}
  alt bag reading effective, first scan
    API-->>E: 200 receipt (bag joins the W35 count queue)
  else reading voided
    API-->>E: 409 no_reading + discrepancy (+ incident if policy set)
  end
  E->>API: POST /readings/{id}/receive/ (no paddle) | POST /bags/{id}/mark-missing/ {reason}
  A->>API: POST /lab-reception-incident-policy/versions/ (missing / no_reading incident types)
  API-->>S: incident (origin lab_reception) for each discrepancy; beat recover_reception_incidents (60 s) links older ones
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P14 (phone) | courier checks with a bag code; review accepted | sync `ovitrap.check` | Reading + Bag `expected` | 2 | COMPLETO-RECORRIDO (R0) |
| 2 | W34 lists | received / no-paddle / expected / discrepancies views, code-point-week filters, server paging | `GET /lab-receptions/`, `/bags/?lab_status=expected&status=active`, `/lab-reception-discrepancies/` (`reception-query.ts:66-129`) | counts and rows | 3 | COMPLETO-RECORRIDO (R1, R6) |
| 3 | W34 scanner | scan a bag (Enter) | `POST /bags/receive/` (`reception-command.ts`) | BagReceipt; bag enters `/egg-counts/queue/` | W35 | COMPLETO-RECORRIDO (R2, R8) |
| 4 | W34 no-paddle row | receive a reading without paddle | `POST /readings/{id}/receive/` | receipt `kind=no_paddle`, never in the count queue | — | COMPLETO-RECORRIDO (R3) |
| 5 | W34 scanner | scan a bag whose reading was voided | `POST /bags/receive/` | 409 `no_reading` or `lab_configuration_unavailable`, discrepancy kept | 7 | COMPLETO-RECORRIDO (R4) |
| 6 | W34 expected view | mark missing with a reason | `POST /bags/{id}/mark-missing/` | 409 `lab_missing` or `lab_configuration_unavailable`, discrepancy kept | 7 | COMPLETO-RECORRIDO (R5, R12) |
| 7 | none (API) | admin sets the incident types for missing / no reading | `GET`/`POST /lab-reception-incident-policy/versions/` | policy revision 1; pending discrepancies get incidents through the beat | W6/W7 | PARCIAL: works by API (R9, R10), no screen and no seed (G1) |
| 8 | W6/W7 | supervisor opens the lab incident | `GET /incidents/{id}/` | incident `I-0000NN`, origin `lab_reception` | — | COMPLETO-RECORRIDO (R11); W7 back-link `incidents/linked-record.test.tsx` 2/2 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts: `scratchpad/replay/b3/lab_produce.py`, `lab_produce2.py`, `lab01.py`, `policy_set.py` (outside git).

- **R0:** `demo-courier-4` (open shift JOR-0276) sent 4 checks. A: OVT-0094, eggs Yes, bag `B-WBF3A-B10E2` → `in_review capture_before_due`, accepted by `demo-supervisor` (201). B: eggs No → `in_review`; accept → 409 `review_blocked` (`capture_before_due`, unblocked by admin). The courier then voided B, so B has no bag. C: OVT-0037, finding `missing`, no paddle → accepted after review. D: OVT-0018, bag `B-WBF3D-C8C74` → accepted, then voided by the courier with `record.void` (accepted).
- **R1:** entomologist: 162 receipts, 692 expected bags; bag A `expected` with field flags `has_eggs: true` (no field count).
- **R2:** `POST /bags/receive/ {code: A}` → 200 with receipt. The same `command_id` again → 200 with an identical body (idempotent). A new `command_id` → 409 `already_received`. Unknown code → 404 `not_found`. Empty code → 400 `blank`.
- **R3:** reading C (`paddle_present: false`) → `POST /readings/{id}/receive/` 200 `kind: no_paddle`, `bag: null`; again → 409 `already_received`.
- **R4:** scan D (voided reading) → 409 `lab_configuration_unavailable`, `discrepancy_id`, `incident_id: null`, `blocked_by.unblocked_by_role: supervisor`. Bag D no longer shows in `/bags/?code=` (status active), but the scan still finds it.
- **R5:** mark-missing on seed bag `B-2026W41-0007` with a reason → 409 `lab_configuration_unavailable`, discrepancy kept. Mark-missing on received bag A → 409 `lab_state_conflict`. No reason → 400 `required`.
- **R6:** `/lab-reception-discrepancies/` → 2 rows (`missing`, `no_reading`), `configuration_pending: true`. `?configuration_pending=true` → 2. Receipts by code → 1. No-paddle receipts → 1.
- **R7:** `demo-supervisor`: `POST /bags/receive/` 403, `GET /lab-receptions/` 403. `demo-entomologist-2` (scope all) sees receipt A.
- **R8:** bag A is in `/egg-counts/queue/` (7 in queue).
- **R9:** `GET /lab-reception-incident-policy/` → `unconfigured`. Entomologist write → 403. Admin write with the type-item `id` → 404: the policy takes the type's `current_version_id` from `/incident-types/`. With the `current_version_id` of `other` → 201 revision 1. The same body again → 409 `lab_state_conflict` (`current_revision: 1`).
- **R10:** the `recover_reception_incidents` beat linked the 3 pending discrepancies within 30–90 s (`configuration_pending` became false).
- **R11:** supervisor reads incidents I-000014 (no_reading D), I-000015 and I-000016 (missing), all with origin `lab_reception`.
- **R12:** a new mark-missing (`B-2026W42-0021`) after the policy → 409 `lab_missing` with `incident_id` set synchronously.

## Lists, states and validations
- Server paging (`RECEPTION_PAGE_SIZE`), ordering `created_at|-created_at`, exact filters `code`, `point`, `week`. The bag API has no center filter, so W34 uses organization scope (`web/src/lab/README.md`).
- One command UUID per explicit scan; Enter-delimited FIFO; no automatic replay of an uncertain write (`reception.test.tsx` "Enter-delimited scans", "unadmitted scan").
- Missing requires a reason (max 1000). Unknown and foreign codes share one 404. No field egg count anywhere (Yes/No flags only).
- Discrepancies show "configuration pending" until an incident exists.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Lost reply, same command resent | original body returned | R2 |
| Session expired while the queue runs | queued scan resumes after re-auth; an old response cannot unlock it | `reception.test.tsx` "old-session response" |
| Concurrent lab writes | 429 `lab_in_progress` (org-wide lab lock); the write is not applied | seen 2–3 times during LAB-02 replay; the web never retries on its own |
| Permission revoked | 403; partial read failure shows Retry per component | R7; `reception.test.tsx` "partial read errors / deep links" |
| No network | write fails; scan stays pending, no optimistic receipt | `reception.test.tsx` (uncertain head pauses the queue) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/lab/reception.test.tsx` (11), `src/incidents/linked-record.test.tsx` (2) | `cd web && npx vitest run <paths>` | 13/13 pass |
| Backend | `test_lab_reception_114.py` (4), `test_lab_api_114.py` (6), `test_lab_policy_114.py` (10) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | all pass (part of a 473-pass run; see LAB-02) |
| E2E | `web/e2e/lab-reception.spec.ts` (synthetic fixture); not run here | — | — |

## Gaps found in this flow
- **LAB-01-G1:** the reception incident policy has no screen and no seed. The endpoint `/lab-reception-incident-policy/` (`backend/lab/urls.py:35-39`, `backend/lab/views.py:391-415`) is on the orphan list (`docs/flows/inventory.md`). A new organization has none (ADM-06 R: 0 policies, 0 incident types). Until an admin sets it through the API, missing and no-reading bags only keep a discrepancy (`backend/lab/incidents.py:53-57`). Blocks integral test: yes (the "missing bag opens an incident" step). Blocks production: yes. Destination: #431 (checklist: seed a default policy with dedicated incident types, or add a section to W64).
- **LAB-01-G2:** `blocked_by` says `unblocked_by_role: supervisor` for `lab_configuration_unavailable` (`backend/lab/reception.py:96-101`). Only `incident.manage_type` (admin) can set the policy. Blocks: no. Destination: backlog.
- **Data left on `wbflows`:** reception incident policy revision 1 (both kinds → incident type `other`, version `362e8a20…`); receipts for `B-WBF3A-B10E2` and reading C; discrepancies and incidents I-000014..16 plus the one for `B-2026W42-0021`; voided checks B and D by `demo-courier-4`; open shift JOR-0276.

## Questions for the owner
- Which incident types should a missing bag and a bag without a valid reading open? Should they be new seeded types ("Bolsa faltante", "Bolsa sin lectura") rather than "Other"?
- Who configures this: the admin in W64, or a fixed seed?
