# Flow ADM-03: API keys and institution API (W66, `docs/institution-api.md`)

- **Roles:** admin (web W66 `/settings/api-keys`: `api_key.read` to list, `api_key.manage` to create and revoke); an external institution calls `GET /api/v1/institution/<indicator>/` with the bearer key.
- **Goal:** issue one key per institution, scoped to a center (optionally a quadrant), a set of portal indicators, a daily limit and a validity window; show the secret once; let the institution read the same protected aggregates as the public portal within its scope; revoke with a reason.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO (API; UI NO VERIFICADO). Issue, scope, every refusal, daily quota, audit events and revocation work end to end. The 12-01 finding is fixed. W66 has no Vitest test (G1). Key usage is recorded but nobody can see it (G2).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W66)
  participant API as /api/v1
  actor I as Institution client
  A->>API: POST /api-keys/ {institution, center_id, quadrant_id?, endpoints[], rate_limit_per_day, valid_from, valid_until}
  API-->>A: 201 + secret cq_live_<prefix>.<secret> (only here, no-store)
  I->>API: GET /institution/<indicator>/ (Authorization: Bearer …)
  alt valid, in window, endpoint allowed, under quota
    API-->>I: 200 aggregates (org-wide mask, then key scope), private no-store; ApiKeyEvent "used"
  else
    API-->>I: 401 invalid_key / revoked_key / key_not_valid_now, 403 endpoint_not_allowed, 429 rate_limited; ApiKeyEvent "refused"
  end
  A->>API: POST /api-keys/{id}/revoke/ {reason ≥ 10}
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W66 list | search, filter by status | `GET /api-keys/?search&status&cursor` (`api-keys-queries.ts:54`) | cursor-paged rows, no secret | 2 | API COMPLETO-RECORRIDO (K4); UI NO VERIFICADO |
| 2 | W66 "New key" sheet | pick center, quadrant, indicators, limit, dates | `POST /api-keys/` (`use-api-key-form.ts:92`) | 201 with secret, shown once in a dialog and kept out of the query cache | 3 | API COMPLETO-RECORRIDO (K1-K3, V1-V7); UI NO VERIFICADO |
| 3 | institution | read an indicator | `GET /institution/<indicator>/` | scoped aggregates, audit event | — | COMPLETO-RECORRIDO (I1-I12) |
| 4 | W66 row "Revoke" | reason, confirm | `POST /api-keys/{id}/revoke/` (`ApiKeyRevokeDialog.tsx:24`) | status revoked, author and reason kept; key refused at once | — | API COMPLETO-RECORRIDO (R1-R4); UI NO VERIFICADO |

## 12-01 audit finding, checked again

| Finding | Now | Evidence |
|---|---|---|
| API keys authenticate nothing (`authenticate_api_key` only used in tests) | fixed (#440, closed) | `InstitutionBearerAuthentication` calls it (`backend/privacy/institution_authentication.py:83`) on `/institution/<indicator>/` (`backend/privacy/urls.py:39-43`); I1-I12 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts: `scratchpad/replay/b6/adm03.py`, `adm03_orm.py` (read-only ORM). The secrets were never printed.

- **K1-K3 (admin, center C-DEMO-01):** `wbf-b6-center` (all 6 indicators, 1000/day) → 201 `active`, secret `cq_live_…` 64 chars, prefix `5dbd7aec2e41`; `wbf-b6-quadrant` (Q-MER-01, `coverage` + `releases_total`, 3/day) → 201 `active`; `wbf-b6-scheduled` (valid from +2 days) → 201 `scheduled`.
- **V1-V7:** second live key for the same institution → 400 `already_has_live_key`; `valid_until` before `valid_from` → 400 `invalid_interval`; endpoint `rfc` → 400 `invalid`; empty endpoints → 400 `empty`; limit 0 → 400 `min_value`; quadrant of another center or unknown center → 404.
- **P:** regulatory, government and coordinator → 403 on list and create.
- **K4:** `?search=wbf-b6` → 3 rows without `secret`; `status=active` → 2, `scheduled` → 1, `expired`/`revoked` → 0.
- **I1:** center key, all 6 indicators → 200, `Cache-Control: private, no-store`, all values `null` + `suppressed: true` (same mask as POR-01).
- **I2:** quadrant key `coverage` → only `Q-MER-01`. **I3:** `readings_total` not in the key → 403 `endpoint_not_allowed`. **I4-I6:** calls 2 and 3 → 200, call 4 → 429 `rate_limited`, `Retry-After` 85371 s (to the next UTC day).
- **I7:** scheduled key → 401 `key_not_valid_now`, `WWW-Authenticate: Bearer`. **I8:** no token → 401 `invalid_key`. **I9:** wrong secret → 401 `invalid_key`. **I10:** unknown indicator → 403. **I11:** admin session cookie → 401 (sessions confer nothing). **I12:** `X-Organization` header → ignored (200, key scope).
- **R1:** revoke reason "short" → 400 `void_reason_too_short` (`min_length` 10). **R2:** the three keys revoked → 200 `revoked`, `revoked_by_name` set. **R3:** revoke again → 400 `already_revoked`. **R4:** revoked key → 401 `revoked_key`.
- **A1 (ORM):** `ApiKeyEvent` per key: created 1, revoked 1, used 7/3/0, refused 3/2/1, with details such as `coverage:rate_limited`, `readings_total:endpoint_not_allowed`; 2 anonymous refusals (no key). No token or digest stored.

## Lists, states and validations
- W66 list: cursor paging (25), search by institution, status segmented filter (active, scheduled, expired, revoked); revoke only on active or scheduled rows (`ApiKeysPage.tsx:16`).
- Form: institution 1-200 chars, center required, at least one indicator, positive integer limit (≤ 1,000,000 server side), dates picked in the organization time zone (start of day / end of day).
- Keys are never edited or deleted; one live key per institution.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Lost create answer | the secret cannot be read again; revoke and issue a new key | `api_keys.py` docstring; K4 (no secret in list) |
| Quota exhausted | 429 with `Retry-After` | I6 |
| Key revoked or expired mid-use | next call 401; nothing cached | R4, I7 |
| Portal disabled | keys keep serving (`INSTITUTION_ALLOW_DISABLED_PORTAL=true` default, **[ASSUMPTION]** in `docs/institution-api.md`) | code read |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_api_keys_w66.py`, `test_institution_api_440.py` | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` (12 files) | 127 passed |
| Web | `src/settings/SettingsPage.test.tsx` (only the hub link); none for `ApiKeysPage` | `cd web && npx vitest run … src/settings/SettingsPage.test.tsx` | 1/1 pass |

## Gaps found in this flow
- **ADM-03-G1:** W66 (`web/src/settings/api-keys/*`) has no Vitest test: create sheet, the one-time secret dialog, revoke dialog and filters are unproven in the browser. Blocks integral test: no (the script can walk it). Destination: #431 (checklist).
- **ADM-03-G2:** `ApiKeyEvent` (used, refused, rate limited) is written on every call but no endpoint or screen shows it (`ApiKeyEvent` appears only in `privacy/api_keys.py`, `institution_authentication.py`, `models.py`); W66 shows no last use and W60 does not include it. Blocks: no. Production: yes for auditing an institution's access. Destination: #431 (checklist: last use in W66 and key events in W60).
- **ADM-03-G3:** with the demo data every institution answer is protected (POR-01-G1), so the integral test cannot see a real figure through a key. Destination: #431 (with POR-01-G1).
- **Data left on `wbflows`:** three revoked keys `wbf-b6-center`, `wbf-b6-quadrant`, `wbf-b6-scheduled` (reason "wbf-b6 replay finished, revoking test key") and their immutable `ApiKeyEvent` rows; the Redis daily counter for `wbf-b6-quadrant` (expires after a day).

## Questions for the owner
- Should institution keys keep working while the public portal is switched off (today: yes)?
- Who may see an institution's usage history: admin only, or regulatory too?
