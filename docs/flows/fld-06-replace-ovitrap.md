# Flow FLD-06: courier replaces a damaged ovitrap (P15), the office sees the lineage

- **Roles:** courier (mobile P15 via the point's lifecycle menu), supervisor (web W4 point page; W30 when a gate fires).
- **Goal:** a trap that is damaged or destroyed is replaced at the same point. The courier picks a reason, scans the new label, takes a photo and confirms. The server ends the old trap, creates the new one with its own code and records the lineage (old → new) with the reason and photo.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the server and web path. Mobile P15 is COMPLETO-AUTO (node tests) and NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P15)
  participant M as Phone (SQLite draft + outbox)
  participant API as API
  actor S as Supervisor (W4 / W30)
  C->>M: point -> Replace: reason (catalog replacement-reason), new label (QR / typed OVT), photo, confirm
  M->>API: upload photo (POST /field/uploads/, PUT, finalize)
  M->>API: sync ovitrap.replace {ovitrap_id, replacement_id (label UUID), reason_code, other_text, evidence_ids}
  API->>API: old trap in scope and active, replacement UUID unused, reason active, GPS/speed gates, photo verified
  alt gates pass
    API-->>M: accepted -> new Ovitrap (label code or next OVT-xxxx) + PhysicalOvitrapLineage; old trap retired
  else gate fires
    API-->>M: in_review (ovitrap_evidence_required, ovitrap_stale_identity, speed/distance) -> W30
  else
    API-->>M: rejected (ovitrap_inaccessible, ovitrap_catalog_item_unknown, invalid_payload, ovitrap_identity_used)
  end
  S->>API: GET /ovitraps/?point=…&status=all, /ovitraps/{id}/history/
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P13/P14 point menu → P15 (`features/ovitrap-lifecycle/LifecycleRoute.tsx`, `P15Screen.tsx`) | reason, label (`LifecycleLabelPage`), photo, confirm | `GET /field/catalog/`, `/field/rules/`, `/me/`, `/field/ovitrap-labels/` | draft; label must be free and not the old trap's own; photo and Other text required | sync | COMPLETO-AUTO (`m-09.test.ts` "AC1: replacement retains fixed point code/lineage and reserves fresh physical UUIDs", "AC1 wiring: M08 checks the replacement physical identity and blocks the retired source"); NOT VERIFIED on device |
| 2 | (background) | photo upload + event | `/field/uploads/` ×3, sync `ovitrap.replace` | OVT-0118 retired, OVT-0119 created on the same point, lineage `damaged` | W4 | COMPLETO-RECORRIDO (R2) |
| 3 | W4 `/quadrants/Q-MER-04/points/Q-MER-04-B2-P10` | supervisor reads the point | `GET /ovitraps/?point=…&status=all&page_size=…` (`web/src/quadrants/point/point-query.ts:48`), `GET /ovitraps/{id}/history/` (`:78`) | both traps listed; history shows the `ovitrap.replace` entry with `lineage_id`, `old_trap`, `new_trap`, `evidence_ids` | — | COMPLETO-RECORRIDO (R5) + Vitest `src/quadrants/point` 10/10 |
| 4 | (background) | phone gets the outcome | bootstrap / sync changes | old trap `is_retired: true`, new trap on the point | P9/P10 | COMPLETO-RECORRIDO (R6) |
| 5 | W30 | a gated replacement waits | `GET /review-items/`, `POST /review-items/{id}/void/` | `ovitrap_evidence_required` / `ovitrap_stale_identity` items | SUP-01 | COMPLETO-RECORRIDO (R1, R3, cleanup) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a4/lc.py` (run 1), `lc2.py` (run 2), `lc3.py` (reads), `cleanup.py`. Courier `demo-courier-3`, shift JOR-0273. All Q-MER-04 points already had a trap, so `demo-coordinator` created `Q-MER-04-B2-P10` and `-P11` (`POST /sampling-points/` → 201; a location outside the block → 400 `point_outside_geometry`).

- **Run 1 (lesson):** events backdated 60 min, before the new point version existed → placement `in_review ovitrap_point_version_unavailable`, and every later lifecycle event on that trap → `in_review causal_parent_pending`. Unknown `ovitrap_id` → `rejected ovitrap_inaccessible`; extra payload key → `rejected invalid_payload {is_recovered: unknown_field}`; `replacement_id` already used → `rejected ovitrap_identity_used`. All 14 in-review items of both runs were voided in W30 afterwards (`cleanup.py`, 14 × 201).
- **R0:** run 2 uses real device times. Placement on P10 with photo → `accepted` (OVT-0118).
- **R1:** reason `no-such-reason` → `rejected ovitrap_catalog_item_unknown`; reason `other` without text → `rejected invalid_payload {other_text: required_for_other}`; no photo → `in_review ovitrap_evidence_required`.
- **R2:** photo 201/204/200 `verified`; `ovitrap.replace` reason `damaged` → `accepted`. Resend same UUID → same `accepted`. Lineage OVT-0118 → OVT-0119, reason label `{es-MX: Dañada, en: Damaged}`.
- **R3:** replacing the already replaced OVT-0118 again → `in_review ovitrap_stale_identity`.
- **R5:** `demo-supervisor` `GET /ovitraps/?point=P10&status=all` → count 2 (OVT-0119, OVT-0118). History of either trap lists every event at the point with its ingest status; the accepted replace carries `effects {lineage_id, old_trap, new_trap, evidence_ids, rule_version_ids}`. Without `status=all` the list is empty once the traps are retired (W4 always sends `status=all`).
- **R6:** fresh phone bootstrap lists OVT-0118 and OVT-0119 with `is_retired: true` (OVT-0119 was removed afterwards in FLD-08).

## Lists, states and validations
- **W4:** same as the pilot ([ovitrap-check.md](ovitrap-check.md)); the current trap is the one not retired and not voided (`web/src/quadrants/point/point-history.ts:97`); history labels `ovitrap.replace` (`point-history.ts:27`).
- **Phone validations:** reason from the downloaded `replacement-reason` catalog (destroyed, damaged, other); Other needs text; the new label follows the placement rules (scanned QR UUID accepted, typed OVT code must be in the pool) and cannot be the old trap's label; photo required; training eligibility can disable Save (see [fld-07-relocate-ovitrap.md](fld-07-relocate-ovitrap.md)).
- **Server validations** (`backend/ovitraps/lifecycle/services.py:94-127`): old trap in the courier's scope and active, device time not before the trap's own event, `replacement_id` never used, reason active in the event's catalog version, GPS/accuracy/speed gates (as in [fld-04-place-ovitrap.md](fld-04-place-ovitrap.md)), evidence present and verified. Strict payload.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network / cold restart | draft and interrupted send survive; retry sends the original UUID once | `m-09.test.ts` "AC3: cold SQLite reopen retains lifecycle draft and interrupted outbox send…" |
| Failed local transaction | draft, references and pending state kept | `m-09.test.ts` "AC3: failed lifecycle transaction retains draft…" |
| Trap retired on the server meanwhile | downloaded retirement blocks the stale capture and archives the draft | `m-09.test.ts` "review 1…", "review 2…" |
| Same UUID resent | stored result returned | R2 |
| Old trap already replaced | in review, no second lineage | R3 |
| Session or shift checks | as in [fld-01-open-shift.md](fld-01-open-shift.md) and [fld-23-offline-sync.md](fld-23-offline-sync.md) | — |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-09.test.ts`, `lifecycle-contract.test.ts`, `lifecycle-projections.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 52/52 pass |
| Web | `src/quadrants/point` (`point-page.test.tsx`, `point-history.test.ts`), `src/operations/reviews` | `cd web && npx vitest run <paths>` | 10/10, 25/25 pass |
| Backend | `test_ovitraps_lifecycle_b_15.py` (59, run by FLD-07 today) | pytest in `wbflows-api-1`, DB `wbf_a` | 59/59 pass (FLD-07 run) |

## Gaps found in this flow
- **FLD-06-G1:** a typed OVT code cannot be used for the new label because the demo label pool is empty; only a scanned QR or manual UUID works, and the server then mints the next OVT code. Same cause as FLD-04-G2. Blocks integral test: yes for the typed-code path. Destination: #454 (label lifecycle) and #431 script.
- **FLD-06-G2:** the code comment of `mobile/src/features/ovitrap-lifecycle/P15Screen.tsx:4` says "The new trap keeps the same number", but the server gives the new trap its label's code or a new OVT code (`backend/ovitraps/labels.py:43-53`; R2: OVT-0118 → OVT-0119). The on-screen text ("The new ovitrap stays in the same place") is correct. Blocks: no. Destination: backlog.
- **FLD-06-G3:** a capture whose device time is before the point version (for example, a phone that captured offline before a point was moved) lands `in_review ovitrap_point_version_unavailable` and holds every later lifecycle event of that trap as `causal_parent_pending` (run 1). Correct by design, but W30 then shows a chain that needs one decision per item. Blocks: no. Destination: backlog (note for the #431 script: do not backdate captures).
- **Phone (NO VERIFICADO, #431):** P15 label scan with the camera, photo, GPS on the S24.

## Questions for the owner
- Should the replacement keep the old trap's code (same physical position, new sticker) or always take the new label's code, as today?

## Data left on `wbflows`
- Points `Q-MER-04-B2-P10` and `Q-MER-04-B2-P11` (version 1, created by `demo-coordinator`).
- OVT-0118 (retired by replacement) and OVT-0119 (its replacement, later removed in FLD-08) on P10; photo uploads of courier-3.
- 14 voided review items (run 1 chain and run 2 gates) on P10/P11, all with reason "Evento de prueba del mapa de flujos; se anula."
