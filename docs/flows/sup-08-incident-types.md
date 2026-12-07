# SUP-08: incident types configuration (W64)

- **Roles:** admin (W64 `/settings/incident-types`, incident configuration manage). Supervisor reads the legacy list only (`incident.read`). Couriers and web reporters consume the types (`GET /incident-types/`, phone catalog). Incident life cycle: [SUP-07](sup-07-incidents.md); phone capture: [FLD-13](fld-13-phone-incident.md).
- **Goal:** create or change an incident type with severity, named escalation chain (supervisor → coordinator → terminal owner), SLAs, evidence minimums and blockers (`dispatch`, `quadrant_closure`); every save is a new version; protected types stay safe.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for W64 itself (T1–T14) with Vitest green. The `quadrant_closure` blocker option only takes effect for incidents that carry a resource (SUP-08-G1).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W64)
  participant API as API
  actor C as Courier phone
  A->>API: GET /incident-types/?page&page_size=25&code&ordering
  A->>API: GET /incident-types/unconfigured-items/, GET /incident-types/owner-options/
  A->>API: POST /incident-types/ or PATCH /incident-types/{id}/ {expected_revision, ...}
  API->>API: IncidentTypeVersion rev+1, catalog version bump
  A->>API: GET /incident-types/{id}/versions/
  C->>API: GET /field/catalog/ (new version) -> type available for incident.report (type_id = current_version_id)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W64 list | open, sort, search by code | `GET /incident-types/?page&page_size=25&code&ordering` (`web/src/settings/incident-types/incident-types-query.ts`) | 5 types; `-code` works; `code=other` exact | edit | COMPLETO-RECORRIDO (T1) + Vitest `w-06.test.tsx` |
| 2 | W64 | discover unconfigured catalog items | `GET /incident-types/unconfigured-items/` | 0 | — | COMPLETO-RECORRIDO (T1) + Vitest "W64 discovers and explicitly configures real protected Other…" |
| 3 | W64 form | owner pickers | `GET /incident-types/owner-options/` | 4 options with `is_terminal_eligible` | save | COMPLETO-RECORRIDO (T1) |
| 4 | W64 form | create | `POST /incident-types/` (`type-write.ts`) | 201 rev 1 | phones | COMPLETO-RECORRIDO (T4) + Vitest "W64 named chain, evidence and blockers roundtrip…" |
| 5 | W64 form | change SLA | `PATCH /incident-types/{id}/ {expected_revision}` | rev 2; stale → 409 | history | COMPLETO-RECORRIDO (T6, T7) + Vitest "W64 coded refusal and revision conflict retain input…" |
| 6 | W64 history | versions | `GET /incident-types/{id}/versions/` | 2 rows | — | COMPLETO-RECORRIDO (T10) |
| 7 | phone | catalog refresh | `GET /incident-types/`, `GET /field/catalog/` | courier sees 6 types, new one at rev 2 | FLD-13 | COMPLETO-RECORRIDO (T11); rendering NO VERIFICADO |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `sup08.py`, `sup09c.py` (E0) (scratchpad `replay/b4`). `demo-admin`.

- **T1:** as in the table. Supervisor-2: list 200, owner-options 403, POST 403.
- **T2–T3 validations:** missing severity/terminal → 400 `required`; invalid code → 400; duplicate `blocker_kinds` → 400; a courier as terminal owner → 409 `incident_configuration`.
- **T4:** `wbf-closure-hold` → 201 rev 1 (SLA 900/1800, `close_evidence_min 1`, blocker `quadrant_closure`). Duplicate code → 400.
- **T6–T9:** SLA 600 → rev 2; stale → 409 (hint `unblocked_by_role: supervisor`); code change → 400 immutable; SLA 0 → 400 `min_value`.
- **T12:** deactivate Other → 409 `protected_other`; `emergency-accident` severity low → 409 `critical_type` (`backend/incidents/configuration.py:185-187`).
- **E0:** created `review-followup` (blocker `quadrant_closure`), which makes W30 "Open incident" work (fixes SUP-01-G1 on `wbflows` only).
- **Blocker effect (from SUP-09):** a phone `incident.report` of type `wbf-closure-hold` scoped to WBF-01 was accepted but created no closure blocker; a W30 open-incident (`review-followup`) did (I-000019).
- **Data left:** types `wbf-closure-hold` rev 2 and `review-followup` rev 1, both active (not deactivated: deactivation is a new version, and `review-followup` is now used by I-000019); catalog version bumped twice; open phone incident of type `wbf-closure-hold` on WBF-01.

## Lists, states and validations
- **List:** server paging 25, `code` exact filter, ordering; Other is always last (`test_other_is_last_in_server_ordering_and_code_lookup_stays_exact`).
- **Validation:** code immutable and unique; terminal owner must be eligible; SLA ≥ 1; Other cannot be renamed or deactivated; critical types keep high severity.
- **No delete:** deactivation is a new version.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two admins edit | 409 revision, input kept until reviewed | T7; Vitest "W64 coded refusal and revision conflict retain input…" |
| Session expires mid-edit | draft kept, no replay | Vitest "W64 reauthentication retains draft and releases a stale attempt…" |
| Transient refresh failure | draft kept | Vitest "W64 retains draft on transient refresh failure…" |
| Phone captures with the previous catalog version | event `in_review` `ovitrap_catalog_version_unavailable` if no snapshot exists; W30 cannot accept it (409 `review_blocked`), only void | SUP-09 (D-phase); SUP-08-G2 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/settings/incident-types/w-06.test.tsx` (9) | shared vitest run (see SUP-02) | pass |
| Backend | `test_incident_type_configuration.py` (`test_manager_only_can_read_configuration_and_reader_keeps_legacy_list`, `test_other_is_last_in_server_ordering_and_code_lookup_stays_exact`) | pytest `wbflows-api-1`, `wbf_b` | pass |

## Gaps found in this flow
- **SUP-08-G1:** the `quadrant_closure` (and `dispatch`) blocker is created only when the incident context has a `resource_id` (`backend/incidents/services.py:155-164`): a motorcycle, an ovitrap marker, or a W30 review subject. Phone P23 sends only a motorcycle `resource_ref` (`mobile/src/features/incidents/domain.ts:25-37`) and web incidents scoped to a quadrant create no blocker, so "blocks quadrant closure" in W64 has no effect for most incidents. Blocks integral test: no. Production: yes (a configured hold silently does nothing). Destination: owner question, then new issue.
- **SUP-08-G2:** every type save bumps the catalog; a capture sent with a catalog version that has no snapshot goes to review and W30 cannot accept it. The phone mitigates by downloading `/field/catalog/` first. Blocks: no / low. Destination: backlog.
- **SUP-08-G3:** the stale-revision hint names role `supervisor` on an admin-only screen. Blocks: no / no. Destination: backlog.
- **SUP-08-G4:** `review-followup` is not in the seed (see SUP-01-G1); W64 can create it. Destination: #431 (setup step).
- **Phone (NO VERIFICADO, #431):** new type visible in P23 after the catalog refresh.

## Questions for the owner
1. Should a quadrant-scoped incident (phone or web) hold the quadrant closure when its type says so?
