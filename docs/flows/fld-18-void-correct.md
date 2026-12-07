# FLD-18: courier voids or corrects an own record (P29 history)

- **Roles:** courier (mobile capture wizard and P29 history), supervisor (web W4 point page, W30).
- **Goal:** nothing is deleted. To fix a capture the courier sends `record.void` (reason code + text) that points at the original, plus the corrected capture. The office sees the original struck through with the reason and the correction next to it.
- **Priority:** P1.
- **Status:** PARCIAL. The server path for an ovitrap check is COMPLETO-RECORRIDO (F1–F7). On the phone, correction exists only inside the capture wizard (repeat check in the same week) and for lifecycle events. P29 is read-only, so other own records (incident, fuel, release, sample, community, supplies) cannot be voided from the phone (FLD-18-G1).

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier
  participant M as Phone (P14 wizard / P29)
  participant API as POST /api/v1/field/sync/
  actor S as Supervisor (W4 / W30)
  C->>M: re-check the same ovitrap this week -> "Correct" (RepeatBlock)
  M->>M: void reason (catalog void-reason) + text >= 10, answers copied from the original
  M->>API: [record.void (voids_event_id = original, device_time = new - 1 ms), ovitrap.check (new)]
  API->>API: find_void_target (own, not voided, not rejected) -> void_locked_record + on_void hook
  API-->>M: accepted, accepted
  M->>M: P29 folds the verdict: original "Anulado", new row "Aceptado"
  S->>API: GET /readings/?point=...&status=all -> original voided with reason; default hides it
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P14 | courier checks an ovitrap | sync `ovitrap.check` | reading + bag | — | COMPLETO-RECORRIDO (F1 OVT-0029 `accepted`) |
| 2 | P14 | a second check the same epi week | sync | rejected `ovitrap_reading_exists`; the wizard shows the repeat warning and "Correct" (`ovitrap-check/RepeatBlock.tsx:15-31`) | correct | COMPLETO-RECORRIDO (F2); UI COMPLETO-AUTO (`m-08.test.ts`) |
| 3 | P14 (correct) | choose a void reason, write why, re-answer | none (local) | `correctionDraft` copies the answers and evidence, never GPS or scope (`ovitrap-check/correction.ts:6-30`); `voidEvent` sets `voids_event_id`, `device_time` 1 ms earlier (`events.ts:20-34`) | sync | COMPLETO-AUTO (`m-08.test.ts` "AC2: placement, lagged bag and repeat correction retain fixed point…", "AC2: corrections retain current capture provenance and require a fresh bag", "AC2: correction transaction failure keeps original lineage…") |
| 4 | (background) | batch `[record.void, ovitrap.check]` | `POST /field/sync/` | `apply_void` (`backend/field_sync/handlers/void.py:51-94`) voids the original and runs its `on_void`; the new check is accepted | W4 | COMPLETO-RECORRIDO (F3: both `accepted`; F4 resend → same) |
| 5 | Lifecycle (P15–P17) | correct a replace, relocate or remove | sync `record.void` (`ovitrap-lifecycle/correction.ts:9-36`) | refused locally once a relocation is decided | — | COMPLETO-AUTO (`m-09.test.ts` "AC2: synced decisions/task and reasoned correction preserve proposal/evidence across service restart"); not replayed |
| 6 | P29 `/history` | courier reads own history | none (SQLite outbox + downloaded `history.*`) | the verdict folds into the original row ("Anulado" struck through, reason, author) | — | COMPLETO-AUTO (`history-decisions.test.ts` "P33 a voided in-review replace is one struck-through 'Anulado' row", `history-domain.test.ts`); screen NOT VERIFIED on device |
| 7 | W4 `/quadrants/…/points/Q-MER-03-B2-P5` | supervisor reads the point | `GET /readings/?point=…&status=all` | original listed with its void reason; default list hides it | — | COMPLETO-RECORRIDO (F7: 10 rows with `status=all`, 9 without; the voided row carries "Marked eggs by mistake; the paddle was clean.") |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script: `fld18.py` (courier `demo-courier-6`, shift JOR-0274 on M-DEMO-02).

- **F1:** OVT-0003 was already checked this week (pilot) → `ovitrap_reading_exists`. OVT-0029 (Q-MER-03-B2-P5), has eggs → `accepted`.
- **F2:** a second check of OVT-0029 → `rejected ovitrap_reading_exists`.
- **F3:** `record.void` (`data-entry-error`, "Marked eggs by mistake; the paddle was clean.") + corrected check (no eggs) in one batch → `accepted`, `accepted`. Three `429 sync_in_progress` retries first (FLD-23).
- **F4:** the same void UUID again → the same `accepted`.
- **F5 (negatives, one batch):** second void of the same original → `already_voided`; unknown target → `void_target_not_found`; reason code `not-a-reason` → `void_reason_code_unknown`; reason "x" → `invalid_payload` `void_reason_too_short {min_length: 10}`.
- **F6:** `demo-courier-5` voiding courier-6's corrected check → `void_target_not_owned`.
- **F7:** `demo-supervisor-2` W4 readings, as above.
- Each rejected event also opened a W30 item of kind `rejected` (F8), by design (`test_sync_idempotency.py::test_a_rejected_event_replays_as_the_same_rejection_with_one_review_item`).

## Lists, states and validations
- Void reason: an active code of catalog `void-reason` (`data-entry-error`, `duplicate-record`, `wrong-location`, `expired`, `damaged`, `lost`, `other`) and text of at least 10 characters (max 1000) (`core/void_reason`; F5). A deactivated code goes to review (`void_reason_code_deactivated`).
- Valid targets: own, same organization, not rejected, not a void, not already voided (`void.py:33-48`). A void inside a skewed or final-upload batch leaves the target intact until review (`void.py:53-58`).
- W4 hides voided rows unless "Show voided"; they render struck through with reason and author (pilot `ovitrap-check.md`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | void and correction stay queued together | `m-08.test.ts` "AC2: correction transaction failure keeps original lineage and evidence intact"; `sync-pass.test.ts` |
| Void arrives before its original | still works | `test_sync_void.py::test_a_void_that_arrives_before_its_original_in_the_array_still_works` |
| Two phones void at once | voided once | `test_sync_void.py::test_two_concurrent_voids_of_one_event_from_two_phones_void_it_once` |
| Clock skew | the void waits for review; target intact | `test_sync_void.py::test_a_void_in_a_skewed_batch_also_waits_for_review` |
| Target has a pending severe source | `in_review causal_parent_pending` | `void.py:79-84` |
| Another courier's or org's record | `void_target_not_owned` / `void_target_not_found` (no leak) | F6; `test_sync_void.py` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-08.test.ts`, `m-09.test.ts`, `history-domain.test.ts`, `history-decisions.test.ts`, `history-ui.test.ts`, `stale-draft-real-save.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 84/84 pass (31 + 39 + 5 + 7 + 1 + 1) |
| Web | W4 point page tests (`web/src/quadrants/point`) | see pilot `ovitrap-check.md` | 35/35 pass (pilot run) |
| Backend | `test_sync_void.py`, `test_void.py`, `test_void_reason.py` | `pytest` in the wbflows api container, DB `wbf_b` | 338/338 pass (shared run) |

## Gaps found in this flow
- **FLD-18-G1:** P29 has no void or correct action (`mobile/src/features/history/P29Screen.tsx`; the only `record.void` producers are `ovitrap-check/events.ts:20-34` and `ovitrap-lifecycle/events.ts:31-48`). The server accepts `record.void` for any own event (`void.py:33-48`). A courier cannot correct a wrong incident, fuel load, release, sample, community activity or supply event from the phone; the courier holds `sample.void`, yet no mobile caller exists. Blocks the integral test: yes if #431 expects "void own record from P29". Production: no. Destination: owner question; then a new issue if the owner wants it, else backlog.
- **FLD-18-G2:** a correction is offered only when the courier re-checks the same ovitrap in the same week. A wrong check discovered later, or from another screen, has no phone path; the supervisor can only void it as a W30 review item if one exists (pilot G-PILOT-5). Blocks: no / no. Destination: same owner question.
- **FLD-18-G3:** P29 rendering, search and the wizard's correct path need the S24. Destination: #431.

## Questions for the owner
1. Which own records should a courier be able to void from the phone (P29), beyond ovitrap checks and lifecycle events?
2. Should a supervisor be able to void an accepted reading from the web without a review item?
