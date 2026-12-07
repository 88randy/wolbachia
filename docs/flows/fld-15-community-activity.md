# Flow FLD-15: community activity (courier P25, promoter W52), supervisor voids in W52

- **Roles:** courier (mobile P25, sync `community.activity`), promoter (web W52 only; the phone refuses this profile), supervisor (W52 list, totals and void with `community_activity.void`).
- **Goal:** record a community activity (door-to-door talk, school talk, meeting…) with zone, type, attendance and an optional incident link with agreements. The office sees totals per zone and type; a wrong record is voided with a reason, never deleted.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the server (phone sync and W52 API). Mobile P25 is COMPLETO-AUTO (node tests) and NOT VERIFIED on the device. W52 UI is NO VERIFICADO: it has no Vitest test (FLD-15-G2).

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P25)
  actor P as Promoter (W52)
  participant API as API
  actor S as Supervisor (W52)
  C->>API: sync community.activity {zone, activity_type, attendance, other_text, incident_id, agreements}
  API-->>C: accepted A-… / rejected (min_value, invalid, community_inaccessible, unknown_field)
  P->>API: POST /community-activities/ {command_id, …}
  API-->>P: 201 receipt (same command_id + same body -> same receipt; other body -> 409)
  S->>API: GET /community-activities/?zone=…&type=… (totals exclude voided)
  S->>API: POST /community-activities/{id}/void/ {reason, expected_revision}
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P25 (`mobile/src/features/community/CommunityScreen.tsx`, `CommunityForm.tsx`) | zone, type, attendance, optional incident + agreements | `community-api.ts` (zone options, catalog, rules) | local draft, outbox | sync | COMPLETO-AUTO (`m-13.test.ts` 7/7); NOT VERIFIED on device |
| 2 | (background) | send | sync `community.activity` | activity A-000007 / A-000008 | W52 | COMPLETO-RECORRIDO (C1–C3) |
| 3 | W52 `/community` (`web/src/community/W52Page.tsx`, `NewActivityDialog.tsx`) | promoter creates | `POST /community-activities/` (`use-activity-form.ts:52`) | A-000009 | list | API COMPLETO-RECORRIDO (C5); UI NO VERIFICADO (no Vitest) |
| 4 | W52 list | supervisor filters zone + type, reads totals | `GET /community-activities/` (`community-query.ts:67,77,84`) | totals exclude voided rows | void | API COMPLETO-RECORRIDO (C6); UI NO VERIFICADO |
| 5 | W52 `ActivityVoidDialog.tsx:25` | void with reason | `POST /community-activities/{id}/void/` | revision 2, struck-through row | — | API COMPLETO-RECORRIDO (C7); UI NO VERIFICADO |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a4/com.py`, `com2.py`. Courier `demo-courier-3`, promoter `demo-promoter`, supervisor `demo-supervisor`.

- **C1 (rejections):** attendance `-1` → `rejected invalid_payload min_value`; attendance `"12"` (string) → `invalid`; type Other without text → `other_text invalid`; unknown zone → `community_inaccessible`; extra field `resident_name` → `unknown_field`.
- **C2:** valid door-to-door talk, 14 people → `accepted` (A-000007); resending the same UUID returns the same result.
- **C3:** linked to incident I-000004 without agreements → `invalid_payload agreements`; with agreements → `accepted` (A-000008).
- **C4:** promoter phone bootstrap and sync → 403 (web-only profile).
- **C5:** promoter W52 catalog has 7 activity types; `POST` → 201 A-000009; same `command_id` and body → same receipt; same `command_id`, other body → 409 `community_command_conflict`; attendance 100000 → 201 (A-000010, later voided; FLD-15-G1).
- **C6:** supervisor list, totals and zone + type filters agree with the rows; `include_voided` only changes the row count, never the totals. Warehouse profile → 403.
- **C7:** void with a short reason → 400; promoter void → 403; supervisor void → 200 (revision 2); second void → 409 `community_revision_conflict`.
- **C8:** the courier's phone bootstrap history shows the community facts.

## Lists, states and validations
- Types from the organization catalog (7 in the demo), Other needs text. Zone must be in the user's scope. Attendance is an integer ≥ 0, upper bound `MAX_ATTENDANCE = 2**53 - 1` (`backend/community/payloads.py:10`). Incident link requires agreements.
- States: active, voided (reason ≥ 10 characters, `expected_revision`). Totals count active rows only.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | draft and outbox survive; resend keeps the UUID | `m-13.test.ts`; C2 |
| Double click on W52 save | same `command_id` returns the same receipt | C5 |
| Two supervisors void at once | second gets 409 | C7 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-13.test.ts` | `cd mobile && node --experimental-strip-types --test test/m-13.test.ts` | 7/7 pass |
| Web | none for `web/src/community` | — | no test |
| Backend | `test_community_b_34.py` | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | 9/9 pass (part of a 263/263 run) |

## Gaps found in this flow
- **FLD-15-G1:** attendance has no realistic upper bound (`backend/community/payloads.py:10`); 100000 people was accepted (C5) and inflates totals until voided. Blocks integral test: no. Production: yes for report quality. Destination: owner question, then backlog.
- **FLD-15-G2:** W52 has no Vitest test, so the screen cannot be COMPLETO-RECORRIDO (create dialog, filters, totals, void dialog). Blocks integral test: no. Production: no. Destination: #431 (hardening pass).
- **FLD-15-G3:** the promoter can only record on the web (phone 403, C4). If promoters work in the field, they type later from a computer. Blocks: no. Destination: owner question.
- **Phone (NO VERIFICADO, #431):** P25 form and incident link on the S24.

## Questions for the owner
- What is the maximum attendance for one activity (for example 500), or should large numbers only ask for confirmation?
- Should promoters record activities from the phone in the field, or is web-only correct?

## Data left on `wbflows`
- A-000007 (courier-3, voided), A-000008 (courier-3, linked to I-000004, active), A-000009 (promoter, active), A-000010 (promoter, attendance 100000, voided).
