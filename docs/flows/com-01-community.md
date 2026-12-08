# Flow COM-01: community activities (W52) and the complaint-to-incident link

- **Roles:**
  - promoter: creates activities (`community.create`);
  - supervisor, coordinator and admin: read; supervisor and admin also void;
  - linking an incident needs `incident.read` in the same center and quadrant.
- **Goal:** record community work (talks, workshops, meetings, cleanups, fairs, loudspeaker notices, other) by zone and date, with agreements. A complaint can be linked to the field incident it caused. Totals feed reporting.
- **Priority:** P2.
- **Status:** PARCIAL.
  - The API is COMPLETO-RECORRIDO: list, filters, totals, create, void, and the incident link from the admin.
  - The phone part is covered in [fld-15-community-activity.md](fld-15-community-activity.md).
  - Missing in the web:
    - W52 can never link an incident (G1), and the promoter could not anyway;
    - the web form requires agreements while the API does not (G2);
    - no Vitest (G3).

## Diagram

```mermaid
sequenceDiagram
  actor P as Promoter (W52 / phone)
  participant API as API
  actor S as Supervisor / admin
  P->>API: GET /community/activities/?page&type_id&date_from&date_to&code&ordering
  P->>API: POST /community/activities/ {type_id, zone, date, attendees, agreements, incident_id?}
  API-->>P: 201 A-0000NN / 404 incident (needs incident.read + same quadrant)
  S->>API: GET /community/activities/ (incident link visible)
  S->>API: POST /community/activities/{id}/void/ {reason, expected_revision}
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W52 `/community/activities` | list, filter type, date range, code; sort; totals | `GET /community/activities/` | rows + totals | create | COMPLETO-RECORRIDO (C1, C2); UI NO VERIFICADO (no Vitest) |
| 2 | W52 "New activity" (`use-activity-form.ts`) | type, zone (18 options), date, attendees, agreements | `POST /community/activities/` | A-0000NN | — | COMPLETO-RECORRIDO (C3); the form requires agreements (line 37) and never sends `incident_id` (lines 52-60) |
| 3 | (none in web) | link to a complaint incident | same POST with `incident_id` | link visible to `incident.read` holders | — | API COMPLETO-RECORRIDO for the admin (C5); FALTANTE in W52 (G1) |
| 4 | W52 row | void with reason | `POST /community/activities/{id}/void/` | voided, hidden by default | — | COMPLETO-RECORRIDO (C7) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/b5/com01.py`, `com01b.py`. Sessions `demo-promoter`, `demo-supervisor-2`, `demo-coordinator`, `demo-admin`.

- **C1:** the list returns 200 for admin, coordinator, supervisor and promoter.
- **C2:**
  - The catalog has 18 zone options.
  - Types: door-to-door-talk, school-workshop, neighborhood-meeting, cleanup-drive, health-fair, loudspeaker-notice, other.
  - Filters `type_id`, date range, `code` and `ordering` work, and the totals match the rows.
- **C3:** a promoter POST with empty agreements → 201 A-000011. The API accepts it; the web form would not (G2).
- **C4:**
  - The promoter has no `incident.read`: `GET /incidents/` → 403.
  - A promoter POST with `incident_id`, even in the same quadrant → 404.
  - Cause: `_link_incident` needs the same center and quadrant plus `incident.read` (`backend/community/services.py:148-161`).
- **C5:**
  - Admin with a quadrant mismatch → 404.
  - Admin in the same quadrant (incident I-000018, zone WBF-01-B1) → 201 A-000012.
  - An incident link without agreements → 400.
- **C6:** the supervisor sees A-000012 linked to I-000018. The promoter sees `incident: null` (redacted).
- **C7:** promoter void → 403. The supervisor voids A-000011 → 200; it is hidden by default.

## Lists, states and validations
- **List:** server paging; filters type, date range, code; sort; totals over the filtered set; "Include voided".
- **States:** active → voided (terminal, reason + revision).
- **Rules:**
  - zone from the catalog;
  - agreements are required in the web form but optional in the API, except when an incident is linked;
  - the incident must be readable by the actor and in the same center and quadrant.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Incident not readable or in another quadrant | 404, nothing created | C4, C5 |
| Void by a promoter | 403 | C7 |
| Phone offline create and sync | covered in FLD-15 | [fld-15-community-activity.md](fld-15-community-activity.md) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | none for `web/src/community` | — | no test (G3) |
| Backend | `test_community_b_34.py` (9) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | 9/9 pass (part of a 161/161 run) |

## Gaps found in this flow
- **COM-01-G1:** a complaint can never be linked to an incident from the web.
  - The W52 form never sends `incident_id` (`web/src/community/use-activity-form.ts:52-60`).
  - The promoter, who records complaints, has no `incident.read`, so even the API refuses them (404, C4).
  - Only an admin in the same quadrant can link today, and only through the API.
  - Blocks integral test: yes if the script includes the complaint link. Production: yes.
  - Destination: #431, after the owner question.
- **COM-01-G2:** the W52 form always requires agreements (`use-activity-form.ts:37`), but the API accepts blank agreements unless an incident is linked (C3, C5). Blocks: no. Destination: backlog (align them after the owner answers).
- **COM-01-G3:** `web/src/community` has no Vitest test. Blocks: no. Destination: #431 (hardening pass).

## Questions for the owner
- Who links a community complaint to an incident: the promoter, the supervisor? Should the promoter see incidents of their quadrant?
- Are agreements always required, or only for some activity types?

## Data left on `wbflows`
- A-000011: promoter, empty agreements; voided by supervisor-2.
- A-000012: admin, linked to incident I-000018 (zone WBF-01-B1); active.
