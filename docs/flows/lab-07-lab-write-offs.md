# Flow LAB-07: lab biological write-offs (W39), RPBI disposal of counted bags

- **Roles:** entomologist and admin (W39 `/lab/write-offs`, `bag.dispose`). Warehouse sees bag write-offs in the shared list (W17) but cannot dispose bags.
- **Goal:** after the egg count, the lab disposes a whole bag as biological waste (RPBI). The record has a reason code, date, owner and a verified RPBI receipt photo. A wrong disposal is voided with a reason, never deleted.
- **Priority:** P2.
- **Status:** ROTO. No bag could be disposed on the isolated stack:
  - The server refuses every bag until the day's independent-QA draw exists. That draw is made only after the local day closes (G1).
  - After the draw, the web path still fails, because W39 never binds the RPBI to the intent (INV-11-G1, see [inv-11-write-offs.md](inv-11-write-offs.md)).
  - The prepare step, the gates and the error envelope are COMPLETO-RECORRIDO.
  - The happy path and the void are only COMPLETO-AUTO (backend tests).

## Diagram

```mermaid
sequenceDiagram
  actor E as Entomologist (W39)
  participant API as API
  E->>API: GET /bags/?code=… (scan or type the bag code)
  E->>API: POST /field/uploads/ + PUT + finalize (RPBI photo, no context)
  E->>API: POST /inventory-intents/ {kind: bag_disposal, bag_id, expected_revision, reason_code, reason, owner_id, date, evidence:[{role: rpbi, upload_id}]}
  API-->>E: 201 intent
  E->>API: POST /write-offs/ {intent_id}
  alt bag counted, day closed, no pending recount, RPBI bound to the intent
    API-->>E: 201 write_off (bag material unavailable)
  else
    API-->>E: 409 inventory_state_conflict blocked_by lab_disposal_unassessed / lab_draw_unassessed / lab_recount_pending / supply_evidence_required
  end
  E->>API: POST /write-offs/{id}/void/?kind=bag {command_id, reason_code, reason}
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W39 (`web/src/inventory/allocation/W39Page.tsx`, `WriteOffWorkspace` kind `bag`) | list bag write-offs | `GET /write-offs/?kind=bag&…` (`allocation-query.ts:44-46`) | table, "include voided" | form | COMPLETO-RECORRIDO (D15, E0) + Vitest |
| 2 | W39 form | scan or type the bag code | `GET /bags/?code&page_size=1` (`allocation-query.ts:123-128`) | bag with `lab.revision` | RPBI | COMPLETO-RECORRIDO (D0) + Vitest "an unknown and a foreign code are indistinguishable" |
| 3 | W39 `RpbiEvidence` | upload RPBI photo | `/field/uploads/` ×3 (no context) | verified, unbound upload | submit | COMPLETO-RECORRIDO (D10: 201/204/200 `verified`) |
| 4 | W39 submit | prepare + execute | `POST /inventory-intents/`, `POST /write-offs/` (`allocation-intent.ts:105-118`, `write-off-draft.ts:98-107`) | `BagDisposition` | list | ROTO live: 409 every time (D1, D8, D11, D12; G1); after the draw it fails with `supply_evidence_required` (INV-11-G1); COMPLETO-AUTO in the backend |
| 5 | W39 row menu | void with reason | `POST /write-offs/{id}/void/?kind=bag` (`use-write-off-void.ts:20`) | struck row; bag material available again | — | NO VERIFICADO live (no disposal to void); COMPLETO-AUTO (`test_inventory_allocations_b_10.py`) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/b5/lab07b.py`, `lab07c.py`, `lab07d.py`, `orm_draw.py` (read-only ORM). Web session `demo-entomologist-2`.

- **E0:** `GET /write-offs/?kind=bag` → 200 count 0 for entomologist-2, admin, warehouse; 403 for regulatory, coordinator, supervisor and promoter. Bag lab states on the demo: expected 688, missing 3, pending_count 4, counted 1.
- **D1 (uncounted bag B-2026W49-0840):** the prepare call returns 201. The execute call returns 409 `inventory_state_conflict`, blocked by `lab_disposal_unassessed` with `unblocked_by_role: warehouse`. The same happens with a verified RPBI (D4), and replaying the same intent returns the same 409.
- **D7–D8 (count first, then dispose):**
  - B-2026W49-0840 counted 12 → the count was drawn for independent QA (`awaiting_independent_qa`), and the disposal returns 409 `lab_recount_pending`.
  - B-2026W49-0793 counted 12 → `counted`, and the disposal returns 409 `lab_draw_unassessed`.
- **D9:** a stale `expected_revision` → 409 `supply_revision_conflict` with `current_revision 1`.
- **D11/D12:** the RPBI was sent both ways: unbound as the web does it, and bound to the intent with `finalize {context: inventory_intent}`. Both still give `lab_draw_unassessed`, because the lab gate runs before the evidence check.
- **Cause (ORM read):** there are no `DailyRecountSample` rows. Every count on this stack was made today, and `close_due_lab_days` (beat, hourly at :10, `backend/config/settings/base.py:437-440`) draws only for closed local days. The existing counted seed bag B-2026W49-0818 fails the same way.

## Lists, states and validations
- **List:** server paging, filters kind (fixed to `bag` on W39), reason, date, "include voided". Columns resolve lot and people names from directories, with short-id fallbacks.
- **Form (`write-off-draft.ts:68-79`):** target found, reason code from the void-reason catalog (write-off reasons: `expired`, `damaged`, `lost`, `other`; Other needs text), date `YYYY-MM-DD`, verified RPBI required for a bag. The owner is the signed-in user.
- **Server gates (`backend/inventory/allocations/bag_dependencies.py:85-140`):** not already disposed; paddle not reused; bag received and counted; no unresolved recount request; the day's recount draw exists and covers this count; revision matches; RPBI bound to the intent (INV-11-G1).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Another user disposed or counted first | 409 `supply_revision_conflict`, form kept | D9 |
| Uncounted, recount pending or day not closed | 409. The screen shows "Unrecognized blocker. Refresh and request warehouse review." (G2) | D1, D8; `web/src/inventory/inventory-failure.ts:30-36` |
| RPBI missing or not verified | submit disabled | Vitest `write-off.test.tsx` "W39 bag disposal is blocked without a verified RPBI and sends it once verified" |
| Double submit | same intent → same answer | D4 replay |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `write-off.test.tsx` (7), `write-off-consequences.test.tsx` (4), `allocation-pure.test.ts` (5) | `cd web && npx vitest run <paths>` | 16/16 pass (they mock the execute call, so they miss INV-11-G1) |
| Backend | `test_inventory_allocations_b_10.py` (28, incl. `test_whole_bag_disposal_retains_lab_audit_and_only_proved_historical_correction`), `test_inventory_allocation_followups.py` (14), `test_lab_api_114.py` (6) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | 48/48 pass (part of a 161/161 run) |

## Gaps found in this flow
- **LAB-07-G1:** a bag cannot be disposed on the day it was counted. The independent-QA draw for that local day is made only after the day closes (`bag_dependencies.py:105-116`, task `close_due_lab_days`). Until then every disposal answers `lab_draw_unassessed`, so a fresh stack (or the #431 run on the same day) cannot reach a disposal. The rule is real (QA must be able to draw the bag), but the tester needs to know it. Blocks integral test: yes, unless the script counts bags one day before W39. Production: no (normal next-day disposal). Destination: #431 (script note + owner question).
- **LAB-07-G2:** the lab blockers are not translated. `lab_disposal_unassessed`, `lab_draw_unassessed` and `lab_recount_pending` are missing from `blockerKeys` (`web/src/inventory/inventory-fields.ts:45`), so W39 shows "Unrecognized blocker… request warehouse review". The envelope also hard-codes `unblocked_by_role: "warehouse"` (`backend/inventory/exceptions.py:19`), but here the entomologist (count, recount) or time unblocks it. Blocks integral test: no. Production: yes (the user cannot tell what to do). Destination: #431 (checklist).
- **LAB-07-G3 = INV-11-G1:** W39 never binds the RPBI to the prepared intent, so even after the draw the disposal fails with `supply_evidence_required`. Blocks integral test and production: yes. Destination: #431 (already listed in [inv-11-write-offs.md](inv-11-write-offs.md)).
- **LAB-07-G4:** W39 offers bags only (`use-write-off-form.ts:77` keeps the page's default kind). The spec says "select bags or lots" (`docs/web-screens.md:75`). Lab biological lots go through W17, which needs `inventory.write_off`, and the entomologist does not hold it. Blocks: no. Destination: owner question.
- **LAB-07-G5:** an uncounted bag (damaged, broken paddle) can never be disposed: `lab_disposal_unassessed` until a count exists. The only way out is a lab rejection or a count. Blocks: no. Destination: owner question.

## Questions for the owner
- Can a bag be disposed before the count (a torn bag, a broken paddle), or must it always be counted or rejected first?
- Must the lab write off biological lots (for example expired Wolbachia mosquitoes) from W39, or does the warehouse do it in W17?

## Data left on `wbflows`
- Counts by `demo-entomologist-2`: B-2026W49-0840 = 12 (drawn for independent QA, recount pending) and B-2026W49-0793 = 12 (counted).
- Prepared but never executed `bag_disposal` intents for B-2026W49-0840, -0793 and -0818. Five verified RPBI uploads, unused or bound to those intents.
- No write-off was created.
