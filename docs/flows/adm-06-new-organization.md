# Flow ADM-06: platform admin creates a new organization

- **Roles:** platform admin (not a profile: `PlatformAdmin` + `IsPlatformAdmin`; web `/platform`, `/platform/new-organization`, `/platform/$slug`); the new organization's first admin.
- **Goal:** the five-step wizard (data, region, centers, admin, review) creates in one transaction the organization, its default profiles, catalogs and rule parameters, its first centers and a new admin. The admin gets a one-time password, which forces a change, or an emailed invitation. Afterwards the platform admin can add centers or admins, re-apply defaults (idempotent), upload a logo, and suspend or reactivate the organization with a reason. Every action is audited.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for every platform API call the screens make. The web screens are NO VERIFICADO: no Vitest covers `web/src/platform` beyond routing, and the browser was off limits (G1). A new organization is not ready for field work: it has no incident types, no lab reception or QA policy, no quadrants and no bands (G2).

## Diagram

```mermaid
sequenceDiagram
  actor PA as Platform admin
  participant API as /api/v1/platform
  actor NA as New org admin
  PA->>API: GET /availability/?slug&username (wizard steps 1 and 4)
  PA->>API: POST /organizations/ {name, slug, country, timezone, epi_week, languages, centers[], admin_*}
  API->>API: bootstrap_organization (profiles, catalogs, rule parameters) + centers + admin + audit, one transaction
  API-->>PA: 201 {organization, admin{username, delivery, temporary_password once}}
  NA->>API: POST /auth/login/ -> must_change_password -> 403 password_change_required elsewhere
  PA->>API: POST /organizations/{slug}/apply-defaults/ | /centers/ | /admins/ | /logo/
  PA->>API: POST /organizations/{slug}/suspend/ {reason} -> members signed out; /reactivate/ {reason}
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | `/platform` | list organizations, status tabs, search | `GET /platform/organizations/` (`platform-queries.ts:58`) | rows with users and centers counts | 2 | COMPLETO-RECORRIDO (O1); screen NO VERIFICADO |
| 2 | wizard steps 1 and 4 | slug and username uniqueness | `GET /platform/availability/` (`platform-queries.ts:93`) | `slug_available`, `username_available` | 3 | COMPLETO-RECORRIDO (O2) |
| 3 | wizard step 5 | create | `POST /platform/organizations/` (`use-organization-wizard.ts:51`, `wizard-draft.ts:115-131`) | org + 9 profiles + 14 catalogs (53 items) + 28 rule parameters + centers + admin membership | 4 | COMPLETO-RECORRIDO (O3–O5) |
| 4 | done step | show the one-time password once | — | admin must change the password at first sign-in | ACC-01 | COMPLETO-RECORRIDO (O10) |
| 5 | `/platform/$slug` | apply defaults, add center, add admin | `POST …/apply-defaults/`, `…/centers/`, `…/admins/` | idempotent seed; new center; audited | — | COMPLETO-RECORRIDO (O6, O7); add admin not replayed (same service as create; `test_platform_admin.py`) |
| 6 | `/platform/$slug` | suspend / reactivate with reason | `POST …/suspend/`, `…/reactivate/` | members lose their sessions; audit history | — | COMPLETO-RECORRIDO (O9, O11–O14) |
| 7 | `/platform/$slug` | logo upload | `POST …/logo/` (multipart) | logo stored | — | NO VERIFICADO (not replayed; `test_platform_admin.py`) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script: `scratchpad/replay/b3/adm06.py` (plus `org_orm.py`, an ORM read-only count). The new organization is `wbf-b3-f3b9`. The temporary password was held only in memory and never printed.

- **O0/O1:** `demo-platform` `/me` → `is_platform_admin: true`, `organization: null`. The list → 1 organization (`demo`).
- **O2:** a free slug and username → both `true`. `demo` / `demo-admin` → both `false`.
- **O3:** `demo-admin` (organization admin, not platform) → 403. Slug "Bad Slug" → 400 `invalid_slug`. Slug `demo` → 400 `slug_taken`. Duplicate center code (case-insensitive) → 400 `duplicate_center_code`.
- **O4:** create (MX, America/Merida, MMWR weeks, es-MX + en, center `WBF-C1`, admin `wbf-b3-f3b9-admin`, delivery `password`) → 201. The detail has centers, admins and history; `temporary_password` is returned once.
- **O5 (ORM count):** 9 profiles, 14 catalogs, 53 catalog items, 28 rule parameters with 28 versions, 1 center, 1 membership. Demo has 14 catalogs and 28 parameters; its 10 profiles include the `wbf-a2` copy from PEO-05.
- **O6:** `apply-defaults` → 200 `{profiles: 0, catalogs: 0, parameters: 0}` (idempotent).
- **O7:** add center `WBF-C2` → 201. The same code again → 400 `center_code_taken`.
- **O9:** suspend with reason "short" → 400 `min_length`.
- **O10:** the new admin signs in → 200 with `must_change_password: true`. `/me/` shows the new organization. `GET /rule-parameters/` → 403 `password_change_required`.
- **O11/O12:** suspend with a reason → 200 `is_active: false`; listed under `status=suspended`. The new admin's session → 401 at once.
- **O13/O14:** reactivate → 200. The history lists `admin.create`, `organization.defaults_apply`, `center.create`, `organization.suspend` and `organization.reactivate`, with actor and reason.
- **G2 evidence (ORM count):** `wbf-b3-f3b9` has 0 incident type versions and 0 reception policies. `demo` has 5 and 1 (the 1 is from LAB-01). The lab count parameters (`lab_count_plausibility_limit`, `lab_recount_sample_per_100`) and the `void-reason` catalog are seeded.

## Lists, states and validations
- Slug `^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$`, `new-organization` reserved; country/timezone validated; `epi_week` `iso|mmwr`; languages `es-MX`/`en` without repeats; 1..20 centers; admin username must be new (`backend/platform_admin/serializers.py`).
- The wizard checks locally first, then availability; an unavailable check never blocks, because create validates again (`use-organization-wizard.ts:30-37`).
- Reasons for suspend/reactivate use the void-reason length limits.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Slug taken between the check and create | 400 `slug_taken` (IntegrityError mapped) | `backend/platform_admin/services.py:180-220`; `test_platform_admin.py` |
| Anything fails during create | single transaction, nothing left half-made | `services.py:193-215` |
| Invitation delivery | email sent on commit by Celery; no password in the response | `services.py:167-172`; not replayed (no mailbox) |
| Organization suspended | members signed out at once | O12 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | none for `src/platform` (only `router.test.tsx` and `AppShell.test.tsx` mention the area) | — | G1 |
| Backend | `test_platform_admin.py` (42), `test_seed_defaults.py` (76) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | 118/118 pass |

## Gaps found in this flow
- **ADM-06-G1:** the platform screens (`OrganizationsPage`, `NewOrganizationWizard`, `OrganizationDetailPage`, dialogs) have no Vitest and no e2e spec. Blocks integral test: no (the API is proven, and the tester walks the wizard by hand). Destination: #431 (checklist: a11y and visual pass of `/platform/*`).
- **ADM-06-G2:** a new organization is not ready for field or lab work. It has no incident types (the phone incident report and lab reception incidents need them), no lab reception incident policy (no UI, LAB-01-G1), no lab QA policy (no UI, LAB-02-G3), no bands (OP07) and no quadrants. Neither the wizard nor the detail page lists what is still missing. Blocks integral test: yes, if the script starts from a new organization. Blocks production: yes for onboarding a second client. Destination: #431 (checklist: an onboarding checklist on `/platform/$slug`, or seed default incident types).
- **ADM-06-G3:** the first admin's email invitation path depends on Celery and SMTP; it was not replayed. Blocks: no. Destination: #18 (deploy: mail settings).
- **Data left on `wbflows`:** organization `wbf-b3-f3b9` ("WBF-b3 Org f3b9", active) with centers `WBF-C1` and `WBF-C2`, admin user `wbf-b3-f3b9-admin` (temporary password unused beyond one sign-in, must change), and 6 platform audit entries.

## Questions for the owner
- Should a new organization get default incident types (including lab "missing bag" / "bag without reading") from the seed, or should each client define its own in W64 first?
- Does the platform admin need to delete or archive a test organization? Today it can only be suspended.
