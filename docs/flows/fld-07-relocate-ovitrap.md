# Flow FLD-07: courier proposes an ovitrap relocation (P16), the supervisor approves or rejects it in W31

- **Roles:** courier (mobile P16), supervisor (web W31, `relocation.decide`); coordinator can read W31 (`relocation.read`) but not decide.
- **Goal:** when a point no longer works (closed house, refusal, unsafe), the courier proposes a new location with a reason and a photo. The proposal reaches the server as `ovitrap.relocate`. The supervisor approves it (the point gets a new version at the new location, same code) or rejects it (a check task is created for the next day).
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path. Mobile P16 is COMPLETO-AUTO (node tests) and NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P16)
  participant M as Phone (SQLite outbox)
  participant API as API
  actor S as Supervisor (W31)
  C->>M: point -> Relocate: reason (catalog relocation-reason, Other needs text), photo, proposed GPS location
  M->>API: GET /field/ovitrap-advisories/{id}/?at=… (suggest relocation after N closed-house weeks)
  M->>API: upload photo, then sync ovitrap.relocate {ovitrap_id, reason_code, other_text, evidence_ids, proposed_location}
  API-->>M: accepted -> RelocationProposal (pending) + notice relocation.pending
  S->>API: GET /relocations/?… (list) / ?code=…&include_voided=true (record)
  alt approve
    S->>API: POST /relocations/{id}/approve/ {expected_revision: 0, reason}
    API-->>M: changes: sampling point version +1 at the new location
  else reject
    S->>API: POST /relocations/{id}/reject/ {expected_revision: 0, reason}
    API-->>M: changes: next-day check task for the point
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P16 (`features/ovitrap-lifecycle/P16Screen.tsx` via `LifecycleRoute.tsx`) | reason, photo, proposed location (GPS) | `GET /field/catalog/`, `/field/rules/`, `/me/`, `/field/ovitrap-advisories/{id}/?at=…` | draft; Other needs text; GPS and photo required | sync | COMPLETO-AUTO (`m-09.test.ts` "AC1: offline relocation is Proposed, retains geometry and requires GPS/photo/Other"); NOT VERIFIED on device |
| 2 | (background) | photo upload + event | `/field/uploads/` ×3, sync `ovitrap.relocate` | `RelocationProposal` pending; notice `relocation.pending` | W31 | COMPLETO-RECORRIDO (L2, L3) |
| 3 | W31 `/operations/relocations` | supervisor lists and opens the proposal | `GET /relocations/` (`relocations-query.ts:21`), `GET /relocations/?code=…&include_voided=true&page_size=1` (`:32`) | reason, old/new location, photo ids, author | decide | COMPLETO-RECORRIDO (L4) + Vitest `relocations.test.tsx` 7/7 |
| 4a | W31 | reject with reason | `POST /relocations/{id}/reject/` (`relocation-command.ts:40-44`) | decision rev 1; next-day task `Q-MER-04-B2-P9:check:2026-12-08` | phone | COMPLETO-RECORRIDO (L5, L6) |
| 4b | W31 | approve with reason | `POST /relocations/{id}/approve/` | decision rev 1; point version 2 at the proposed location | phone | COMPLETO-RECORRIDO (L8, L9) |
| 5 | (background) | phone gets the outcome | bootstrap / sync changes | new task, or point at the new location (version 2) | P9/P10 | COMPLETO-RECORRIDO (L6, L9) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a/fld07.py`. Courier `demo-courier-3`, shift JOR-0273, ovitrap OVT-0117 on `Q-MER-04-B2-P9` (placed in FLD-04). Supervisor `demo-supervisor`.

- **L0:** catalog `relocation-reason` = closed-house, resident-refused, unsafe-location, other (Other). `GET /field/ovitrap-advisories/{id}/` without `at` → 400 `required` (the phone always sends `at`).
- **L1:** relocate without photo → `in_review ovitrap_evidence_required` (left pending in W30). Proposed location `[200, 95]` → `rejected invalid_payload {proposed_location: [invalid_location]}`.
- **L2–L3:** photo uploaded (201/204/200 `verified`); `ovitrap.relocate` to ~23 m away → `accepted`.
- **L4:** `GET /relocations/?ordering=-created_at` → 1 pending row (OVT-0117, Q-MER-04-B2-P9) with `old_location`, `new_location`, `reason_code`, `evidence_ids`, `created_by_name`. Lookup by `code` → 1 row. The `code` equals the proposal UUID (G1).
- **L5:** reject with reason "x" → 400 `void_reason_too_short {min_length: 10}`. Reject with a real reason → 201, `next_day_task {code: Q-MER-04-B2-P9:check:2026-12-08, due_date: 2026-12-08}`. A later approve on the same proposal → 409 `geography_decision_conflict / relocation_revision_conflict`. `demo-coordinator` approve → 403.
- **L6:** courier bootstrap now has task `Q-MER-04-B2-P9:check:2026-12-08` (action `check`).
- **L7–L8:** a second proposal right after the rejection → `accepted`; supervisor approve → 201 with `point_version {version 2, location [-89.6065, 20.9578]}`.
- **L9:** `GET /sampling-points/{id}/versions/` → 2 versions; courier bootstrap shows the point at the new location, version 2.

## Lists, states and validations
- **W31:** server paging (25), sortable `created_at`, `event__device_time`, `ovitrap__sampling_point__code`; filters in the URL; voided proposals hidden behind the toggle (`relocation-table.ts:4-10`). Decision needs a reason ≥ 10 characters; offline decisions keep the reason and send nothing; a 409 refreshes the evidence and keeps the reason; a scoped 403/404 discards the private reason. Read-only users see evidence without controls.
- **Server validations:** reason must be an active catalog item of the event's catalog version (`catalog_version_unavailable` / `catalog_deactivated` → review); Other needs text; GPS and speed gates as in placement; evidence required and verified (`backend/ovitraps/lifecycle/services.py:119-123`); proposed location must be finite WGS84 `[lng, lat]`. Decision: only one per proposal (`expected_revision` must be 0), not on a closed quadrant or retired point, not when the trap was voided/replaced/removed (`backend/geography/decisions/services.py:95-139`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network / cold restart | lifecycle draft and interrupted outbox send survive; retry sends the original UUID once | `m-09.test.ts` "AC3: cold SQLite reopen retains lifecycle draft and interrupted outbox send…" |
| Failed local transaction | draft, references and pending state kept | `m-09.test.ts` "AC3: failed lifecycle transaction retains draft…" |
| Reasons not downloaded / offline | the page says so and retries; last lists kept offline | `m-09.test.ts` "no downloaded reasons…", "offline keeps the last lists…" |
| Training requirement expired | Save disabled, draft kept | `m-09.test.ts` "M15 expired configured training disables new M09 save…" |
| Two supervisors decide at once | second gets 409 | L5; `relocations.test.tsx` "409 refreshes current evidence and retains the reason without a second POST" |
| Session lost while deciding | reason discarded on 403/404 | `relocations.test.tsx` "a scoped 403 discards the private reason…" |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-09.test.ts`, `lifecycle-contract.test.ts`, `lifecycle-projections.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 52/52 pass |
| Web | `src/operations/relocations/relocations.test.tsx` (7), `relocation-command.test.ts` (2), `src/quadrants/point` (10) | `cd web && npx vitest run <paths>` | 19/19 pass |
| Backend | `test_ovitraps_lifecycle_b_15.py` (59) | pytest in `wbflows-api-1`, DB `wbf_a` | 59/59 pass |

## Gaps found in this flow
- **FLD-07-G1:** the relocation proposal has no human code: the API `code` is the proposal UUID (`backend/ovitraps/lifecycle/serializers.py:124` `code = serializers.UUIDField(source="id")`), so W31 links and searches carry a database id. CLAUDE.md asks for human codes in routes. Blocks integral test: no. Production: no. Destination: backlog.
- **FLD-07-G2:** a relocation without a photo is not rejected; it lands `in_review ovitrap_evidence_required` (L1) and waits in W30 for a void. The phone never sends it (photo required), so it only adds noise if a client misbehaves. Blocks: no. Destination: backlog.
- **FLD-07-G3:** a courier can send a new proposal for the same trap right after a rejection (L7), with no cooldown or link to the rejected one. Blocks: no. Destination: owner question.
- **Phone (NO VERIFICADO, #431):** P16 camera and GPS on the S24, the advisory banner ("suggest relocation") after `closed_house_weeks_to_relocate` (2) weeks.

## Questions for the owner
- After a rejected relocation, may the courier propose again at once, or should the new proposal wait (or require a different reason)?
- Should relocation proposals get a human code (for example `RLC-0001`) for W31 links and phone references?
