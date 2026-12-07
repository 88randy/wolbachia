# REL-06: release records (W46 list, map and record)

- **Roles:** coordinator and regulatory (W46 `/releases`, `release.read`); supervisor and admin can also read. Warehouse and entomologist: 403.
- **Goal:** see every release the phones recorded, filter by center and quadrant, open a record by its code (`/releases/LIB-0016`) with its provenance (permit version, lot, device, schedule task, rules and catalog versions), and know how many releases still wait in review.
- **Priority:** P1.
- **Status:** **PARCIAL.** List, filters, code lookup and record are COMPLETO-RECORRIDO. The "in review" link counts wrong (REL-06-G1) and rejected or blocked releases never appear in W46 (REL-06-G2). Capture is in [fld-10-record-release.md](fld-10-record-release.md).

## Diagram

```mermaid
sequenceDiagram
  actor C as Coordinator (W46)
  participant API as API
  C->>API: GET /releases/?page=1&page_size=25 (+center, quadrant, ordering)
  C->>API: GET /review-items/?kind=in_review&page_size=100 (in-review link)
  C->>API: GET /releases/?code=LIB-0016&page=1
  C->>API: GET /releases/{id}/
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W46 list + map | open | `GET /releases/?page=1&page_size=25` (`web/src/releases/records/releases-query.ts:48`) | 16 releases, newest `LIB-0016`, all `blocked_by []` | filter | COMPLETO-RECORRIDO (R1) |
| 2 | W46 | filter center / quadrant, sort | same + `center`, `quadrant`, `ordering` | Q-MER-04 → 3; center → 11; `ordering=created_at` → `LIB-0001` | record | COMPLETO-RECORRIDO (R2) |
| 3 | W46 "in review" link | count releases waiting | `GET /review-items/?kind=in_review&page_size=100` (`ReleasesInReview.tsx:22-26`) | link text and target W30 | W30 | PARCIAL: wrong count (R7, REL-06-G1) |
| 4 | W46 record | open by code | `GET /releases/?code=…&page=1`, then `GET /releases/{id}/` (`releases-query.ts:53-73`) | permit code, lot, device, quantity, location, schedule task, provenance | — | COMPLETO-RECORRIDO (R3, R4) + Vitest `release-code-route.test.tsx` (3) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `rel06.py` (scratchpad `replay/b2`). Read only; no data changed.

- **R2:** `ordering=quantity` → 400; `quadrant=not-a-uuid` → 400.
- **R4:** provenance carries `permit_version`, `permit_type`, `official_document`, `source_lot_version`, rules and catalog versions and the schedule task.
- **R5:** unknown code → 0 rows (record shows "not found").
- **R6:** `demo-regulatory`, `demo-supervisor-2`, `demo-admin` → 200; warehouse and entomologist users → 403.
- **R7:** the review queue has 19 items whose `event_type` contains "release", but only 3 are pending (16 already accepted). `ReleasesInReview` does not filter by `decision_state`, so the link would say 19. It also caps at 100 rows.
- **R8:** rejected captures (`release_permit_suspended`, `release_schedule_invalid`, `release_evidence_required`, `release_zone_invalid`) exist only as rejected items in W30; `GET /releases/` returns only stored releases, so W46 never shows a blocked release.
- **R9:** coordinator can read `/review-items/` (200) but not decide.

## Lists, states and validations
- **Paging and filters on the server:** page 25, `center`, `quadrant` (UUID), `ordering` limited to the allowed fields; filters in the URL.
- **Status:** `release-status.ts` shows "in review" only when a stored release has `blocked_by`; every stored release in the replay was accepted.
- **Map:** markers only for valid `[lng, lat]` (`release-status.ts`); the table is the equivalent of the map.
- **No delete or edit:** records are read only; corrections go through the capture flow.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Unknown or foreign code | "not found", no other org's data | R5; Vitest `release-code-route.test.tsx` |
| Invalid filter value in the URL | API answers 400 (screen behaviour not replayed) | R2 |
| No `review.read` | the in-review link is hidden | `ReleasesInReview.tsx:20-27` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/releases/records/release-code-route.test.tsx` (3) | `cd web && npx vitest run src/operations/reviews src/scheduling src/incidents src/releases` | 28 files, 144/144 pass (shared run); no Vitest for the W46 list or map |
| Backend | `test_releases_b_20.py`, `test_release_hardening_343.py` (8) | pytest in `wbflows-api-1`, DB `wbf_b` | 229/229 pass (shared run) |

## Gaps found in this flow
- **REL-06-G1:** the W46 "in review" link counts every release review item, decided or not, capped at 100 (`web/src/releases/records/ReleasesInReview.tsx:22-26`). Replay: 19 shown vs 3 pending. Blocks: no / yes (misleading). Destination: #431.
- **REL-06-G2:** blocked or rejected releases never appear in W46, although `docs/web-screens.md:82` says "each blocked release says which condition failed". They live only in W30. Blocks: no / yes for regulatory reporting. Destination: owner Q1, then backlog or new issue.
- **REL-06-G3:** no Vitest for the W46 list, filters and map (same as FLD-10-G2). Destination: #431.

## Questions for the owner
1. Should regulatory see rejected release attempts (for example, under a suspended permit) in W46, or is W30 enough?
