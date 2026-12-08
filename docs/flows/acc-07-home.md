# ACC-07: home per profile, "needs your attention" (W2)

- **Roles:** every office profile (W2 `/`). Platform admin has its own home ([adm-06-new-organization.md](adm-06-new-organization.md)).
- **Goal:** after sign-in each person sees today's figures for their work and a short list of records that need them now, each linked to the filtered list or record behind it.
- **Priority:** P2.
- **Status:** PARCIAL. The summary call, its cards and their links are COMPLETO-RECORRIDO for every demo profile (H1–H13) and the card figures equal the lists they open. But W2 only knows incidents and two operations figures: entomologist and warehouse get an empty home, promoter, regulatory and government have no `home.read` and see a greeting only, and "needs your attention" lists only overdue incidents, so it was empty while 11 cases were escalated (ACC-07-G1, G2).

## Diagram

```mermaid
sequenceDiagram
  actor U as Office user
  participant W as Web W2 (/)
  participant API as /api/v1
  U->>W: lands on / after sign-in
  alt me.permissions has home.read
    W->>API: GET /home/summary/
    API-->>W: cards[] (operations.read: tasks_pending_today, couriers_in_field; incident.read: incidents_open/critical/overdue/escalated), critical[], attention[], link_filters
    W->>U: strip of stages (value + link), inbox "needs your attention" (critical + overdue incidents)
    U->>W: click a stage or an item
    W->>U: /incidents?state=open..., /dashboards/operations, /operations/shifts?status=open, /incidents/I-xxxxxx
  else no home.read
    W->>U: greeting only (shortcuts = [])
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W2 `/` | page loads (`home/use-home-model.ts:90-121`) | `GET /home/summary/` (`discovery/discovery-query.ts`), only with `home.read` | `Cache-Control: private, no-store`; figures at `cutoff` | 2 | COMPLETO-RECORRIDO (H1–H12) |
| 2 | W2 strip | stages from `HOME_STAGES` (`home/home-cards.ts:22-56`), only those present in `cards` | — | Open (+ escalated line, critical badge), Overdue, Tasks today, Couriers in field | lists | COMPLETO-RECORRIDO (H13: figures equal the lists) |
| 3 | W2 inbox | "needs your attention": critical then overdue incidents, max 5 each (`discovery/selectors.py:124-176`, `HOME_LIST_LIMIT 5`) | same call | each row opens W7 (`openRecord`) | W7 | PARCIAL (only incidents; empty with 11 escalated cases, G1) + Vitest `HomePage.test.tsx` 2/2 |
| 4 | W2 | profile without work grants but with `home.read` | same call | `support.contact` notice when no readable type and no card (`selectors.py:129-137`) | — | COMPLETO-AUTO (`test_home_without_work_grants_only_offers_business_support`); no demo profile in that state |
| 5 | W2 | profile without `home.read` | none | greeting only; `shortcuts={[]}` (`home/HomePage.tsx:30`) | sidebar | COMPLETO-RECORRIDO (H7, H8, H10: 403 if called) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script outside git: `scratchpad/replay/a6/home_search.py` (log `home_search.log`), read-only. Web session per profile, `GET /home/summary/`:

| # | Profile | `home.read` | Cards | Critical | Attention |
|---|---|---|---|---|---|
| H1 | demo-supervisor | yes | tasks_pending_today 52, couriers_in_field 6, incidents_open 11, critical 1, overdue 0, escalated 11 | I-000010 | none |
| H2 | demo-supervisor-2 | yes | same figures | I-000010 | none |
| H3 | demo-coordinator | yes | same figures | I-000010 | none |
| H4 | demo-entomologist | yes | **none** | none | none |
| H5 | demo-entomologist-2 | yes | **none** | none | none |
| H6 | demo-warehouse | yes | **none** | none | none |
| H7 | demo-promoter | no | 403 `permission_denied` | — | — |
| H8 | demo-regulatory | no | 403 `permission_denied` | — | — |
| H9 | demo-admin | yes | same figures as H1 | I-000010 | none |
| H10 | demo-government | no | 403 `permission_denied` | — | — |
| H11 | demo-platform | — | 403 `no_active_membership` (platform home instead) | — | — |
| H12 | demo-courier-2 | no | 403 `permission_denied` (couriers use the phone) | — | — |

- **H13 (links):** as demo-supervisor, each incident card equals the list it links to: open 11 = `/incidents/?kind=reported&state=open` 11; critical 1 = `…&severity=critical` 1; overdue 0 = `…&overdue=true` 0; escalated 11 = `…&escalated=true` 11.
- The 11 escalated cases come from the escalation beat (SUP-07): after escalating they get a new deadline, so none is overdue and the attention list is empty.

## Lists, states and validations
- Loading: the strip and inbox show their skeletons until the summary arrives; error: one retry action for both (`use-home-model.ts:97-99`).
- Empty: a stage whose card is missing is not drawn; the inbox shows its empty state; "View all" goes to `/incidents?state=open`.
- Unknown severity from a newer server shows "Estado desconocido", never the raw value (Vitest).
- Server: the summary takes no parameters and never accepts an organization selector (`test_home_requires_home_read_and_never_accepts_an_organization_selector`); every card carries the filters it links to (`test_home_cards_match_the_linked_incident_list_filters`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Summary fails or no network | strip and inbox show the load error with retry | `use-home-model.ts:97-99` (no Vitest for it) |
| Session expired | shell session-expiry dialog (ACC-01) | `session-expiry.test.tsx` |
| `home.read` removed | the summary is no longer requested; a direct call is 403 | H7 |
| Scope narrowed | figures recomputed with the member's current scope on the next load | `test_core_b_27.py::test_center_and_quadrant_scope_hide_records_from_counts_hits_and_history` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/home/HomePage.test.tsx` (2 tests: severity labels only) | `cd web && npx vitest run src/home` | 2/2 pass |
| Backend | `tests/test_core_b_27.py` (home and discovery, 16 tests) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (232/232 run) |

## Gaps found in this flow
- **ACC-07-G1:** "needs your attention" lists only critical and overdue incidents (`backend/discovery/selectors.py:157-158`). Escalated cases, held captures (W30), pending relocations (W31), closed shifts to validate (W29), open discrepancies, lab work and expiring certificates never appear. With the beat running, the demo had 11 escalated cases and an empty list (H1, H13). Blocks integral test: no. Production: no. Destination: backlog (W2 content per profile).
- **ACC-07-G2:** five of nine office profiles get an empty home. Entomologist and warehouse have `home.read` but no card source (`backend/analytics/selectors.py:518-551` adds only operations cards; incident cards need `incident.read`), so W2 shows a title and an empty inbox (H4–H6). Promoter, regulatory and government lack `home.read` (`backend/organizations/defaults.py`) and W2 renders `shortcuts={[]}` (`web/src/home/HomePage.tsx:30`), although the hook comment says "the page shows only the area shortcuts" (`use-home-model.ts:87-88`). Blocks: no / no. Destination: backlog.
- **ACC-07-G3:** W2 has no Vitest for profile-dependent content, the loading/error state or the stage links; only two severity-label tests exist. Blocks: no / no. Destination: #431 (per-profile home journey).
- **ACC-07-G4:** the design's "daily sentence" and critical red band (`docs/web-screens.md:38`) are not built; the critical item is a badge on the "Open" stage plus a row in the inbox. Blocks: no / no. Destination: backlog.

## Data left on `wbflows`
- None (read-only).

## Questions for the owner
- What should "needs your attention" contain for each profile (escalated cases, held captures, relocations, shifts to validate, lab, warehouse)?
- Should promoter, regulatory and government get `home.read` and a home with their own figures?
