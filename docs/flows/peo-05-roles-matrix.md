# Flow PEO-05: roles and permissions matrix (W65)

- **Roles:** admin (web W65 `/settings/roles`, views "Profiles" and `?view=memberships`).
- **Goal:** the admin sees each profile with its permission codes and scope, changes a profile's permissions and scope with revision control, copies a profile into a new one, and edits each membership's profiles and scope. The last administrator can never be removed. The web never branches on profile names: it reads `GET /me/` `permissions[]`.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for every W65 call (list, detail, copy, permission change, stale revision, membership filters and change-scope) with Vitest `w-03.test.tsx` 22/22. Per-cell scope and the read-only external profiles of the spec are not supported by the contract (G1), and six permission codes can be granted by nobody (G2).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W65)
  participant API as /api/v1
  A->>API: GET /roles/?page&page_size&search&ordering
  A->>API: GET /memberships/?profiles=<id>&is_active (members per profile)
  A->>API: GET /roles/{id}/ (fresh snapshot when the dialog opens)
  A->>API: PUT /roles/{id}/permissions/ {permissions, scope, expected_revision}
  alt revision changed
    API-->>A: 409 stale_revision -> explicit refresh and review
  else code the actor cannot grant / last admin
    API-->>A: 403 permission_denied / refusal, draft kept
  end
  A->>API: POST /roles/ {copy_from, label_es, label_en}
  A->>API: ?view=memberships: GET /memberships/, POST /memberships/{id}/change-scope/
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W65 Profiles | list profiles, search, sort, members per profile | `GET /roles/` (`settings/organization/use-w-03.ts:37-49`), `GET /memberships/?profiles=` (`ProfileMembersCell.tsx:19`) | 9 seeded profiles with codes and scope | 2 | COMPLETO-RECORRIDO (R1, R6) |
| 2 | W65 scope dialog | open a profile: fresh snapshot | `GET /roles/{id}/` (`scope-requests.ts:10-17`) | current permissions, scope, revision | 3 | COMPLETO-RECORRIDO (R1) |
| 3 | W65 scope dialog | toggle permission codes, set center/quadrant scope, save | `PUT /roles/{id}/permissions/` (`scope-requests.ts:40-47`) | new revision | — | COMPLETO-RECORRIDO (R3, R4, R5) on a copied `wbf-` profile |
| 4 | W65 "Copy profile" | new profile from an existing one, both names | `POST /roles/` (`people-requests.ts:82-88`, `use-copy-profile.ts`) | new profile with the same codes and scope | 3 | COMPLETO-RECORRIDO (R2) |
| 5 | W65 `?view=memberships` | list memberships, filter by profile and status | `GET /memberships/?page&page_size&profiles&is_active` (`use-w-03.ts:50-70`) | rows with user name, profiles, scope | 6 | COMPLETO-RECORRIDO (R6) |
| 6 | W65 / W49 scope dialog | change a membership's profiles and scope | `POST /memberships/{id}/change-scope/` (`scope-requests.ts:48-54`) | new revision; stale → 409 | — | COMPLETO-RECORRIDO (PEO-01 R4) |
| 7 | any office screen | permissions take effect | `GET /me/` `permissions[]` | menus, routes and buttons follow codes | — | COMPLETO-AUTO (`router/area-access.test.ts` 15/15, `w-03.test.tsx` live scope-change cases) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a2/acc_peo.py`; writes only on a new profile copied with a `wbf-a2` name (run 1). Default profiles were only read.

- **R1:** `GET /roles/?page=1&page_size=50` → 200, count 9: admin 140 codes, community_promoter 8, coordinator 30, courier 18, entomologist 38, government 1, regulatory 16, supervisor 50, warehouse 27 (all revision 2, matching `docs/flows/inventory.md` §2). `GET /roles/{courier}/` → scope `centers all, quadrants all`. `search=courier` → 1.
- **R2:** `POST /roles/ {copy_from: courier, label_es: "wbf-a2 copia a27ef0", label_en: "wbf-a2 copy a27ef0"}` → 201, slug `wbf-a2-copia-a27ef0`, revision 1, active.
- **R3:** `PUT /roles/{copy}/permissions/` without `incident.create` → 200, 17 codes, revision 2.
- **R4:** the same body again (revision 1) → 409 `stale_revision`.
- **R5:** a body with an unknown code `no.such_code` → 403 `permission_denied`: the service refuses any code the actor's own scope does not allow (`backend/organizations/services.py:295-306`), so an unknown code reads as "not yours to grant".
- **R5b:** `PUT` adding the real code `shipment.create` (held by no profile, the admin included) → 403 `permission_denied` (`grant.py`, a first try got 429 `administration_in_progress` from another agent's admin write and was repeated 8 s later). An organization admin cannot grant a code they do not hold.
- **R6:** `GET /memberships/?is_active=true` → 16 rows, keys `created_at, created_by, created_by_name, id, is_active, profiles, revision, scope, user, user_display_name`; `?profiles=<courier>` → 6.
- **R7:** `demo-supervisor` → `GET /roles/` 403, `GET /users/` 403, `GET /devices/` 403 (`permission_denied`).

## Lists, states and validations
- Server paging and search; the memberships view lives in the URL (`?view=memberships`) and its filters are chips.
- One guarded write at a time, no automatic replay after re-authentication (`use-admin-write.ts`, `run-admin-write.ts`).
- Revision conflicts require an explicit refresh and review; the draft is kept (`w-03.test.tsx` "concurrent permission edits require an explicit refresh…").
- A delegated admin can revoke a code they cannot grant (`w-03.test.tsx` "a delegated administrator can revoke…").
- Last-administrator guard on profile and membership changes (`test_profile_admin_guards.py`; `w-03.test.tsx` "last-admin refusal preserves draft and revision").
- The seed is additive and never re-grants a code an admin revoked (`docs/flows/inventory.md` §2).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Another admin saved first | 409, explicit review | R4; `w-03.test.tsx` |
| Session expired during save | no replay; draft usable after re-auth | `w-03.test.tsx` "a refused write is never replayed after reauthentication…" |
| Own scope changed while editing | page remounts, old results cleared | `W65Page.tsx` key on identity/authorization; `w-03.test.tsx` "a center-scope change clears old configuration results…" |
| Save succeeded but identity check failed | dialog closes, no replay | `w-03.test.tsx` "a saved change with failed session verification…" |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/settings/organization/w-03.test.tsx`, `scope-draft.test.ts`, `src/router/area-access.test.ts`, `src/people-admin/people-admin.test.tsx` (copy profile, memberships view) | `cd web && npx vitest run <paths>` | 22/22, 5/5, 15/15, 10/10 pass |
| Backend | `test_organizations_b_01.py` (18), `test_profile_admin_guards.py` (7), `test_membership_list_filter.py` (1), `test_account_authority.py` (5) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (part of a 337/337 run) |
| E2E | `web/e2e/w-03.spec.ts` exists (axe, focus, themes); not run here | — | — |

## Gaps found in this flow
- **PEO-05-G1:** the spec's matrix is not what the contract allows. `docs/web-screens.md` W65 asks for "scope per cell" and fixed read-only external profiles; the API has scope per profile only and no fixed/read-only flag, so the web treats empty or `portal.*`-only bundles as read-only by heuristic (`web/src/settings/organization/README.md` "Contract gaps returned to B-01 (#99)"). Blocks: no. Destination: backlog.
- **PEO-05-G2:** six codes required by views can be granted by nobody. `material_request.create|deliver|notify|void` and `shipment.create|void` (`backend/lab/shipments/views.py:82-83,122-125`) are in no default profile, the admin included, and an admin may only grant codes their own scope allows (`backend/organizations/services.py:295-306`; R5b). The matrix lists only the actor's codes plus the codes of the listed profiles (`web/src/settings/organization/use-roles-table.ts:13-17`), so these never appear either. W38/W41 writes are unreachable without a seed change. Blocks integral test: yes for W38/W41 writes. Production: yes. Destination: #431 (checklist: add the six codes to the admin default, or decide which profile owns them); see LAB-06/LAB-09.
- **PEO-05-G3:** there is no list of grantable codes. The Profile API has no permission catalog; the web can only toggle codes that some profile already shows. A new code reaches a profile only through the seed or a copy. Blocks: no. Destination: backlog.
- **Note:** the test profile `wbf-a2-copia-a27ef0` stays in the `wbflows` database (no delete; nobody is assigned to it).

## Questions for the owner
- Do you need different scope per permission inside one profile (spec), or is one scope per profile enough?
- Which profile should own material requests and UIEB shipments (`material_request.*`, `shipment.*`): admin, entomologist, regulatory?
