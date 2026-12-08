# Flow REG-05: retention (W61)

- **Roles:** regulatory and admin (web W61 `/regulatory/retention`, guarded by `access_log.read`); system (Celery beat in `wbflows-beat-1`).
- **Goal:** per data type, show the retention period, the action at expiry, the last nightly run and its receipt; the nightly jobs apply the policy (#120: identifiable location 30 days, backups 35 days, token families 90 days, session audit 365 days, holds).
- **Priority:** P3.
- **Status:** PARCIAL. W61 is a read-only view of the two security-metadata settings (COMPLETO-RECORRIDO on the API, R1–R2; no Vitest). The token-family pruning job exists and is tested (COMPLETO-AUTO). Everything else #120 asks for is FALTANTE: no policy model, no run receipt (so "last run" is always empty), no location minimization, no holds (G1–G3).

## #120 retention scope: what exists

| #120 item | Now | Evidence |
|---|---|---|
| Token families deleted 90 days after end, live and final-upload windows protected | exists: `prune_ended_token_pairs` (`backend/accounts/token_retention.py:71-94`), nightly 03:30 UTC | `test_token_retention.py` 41/41; beat schedule `backend/config/settings/base.py:449-452` |
| Session audit dissociated after 365 days | exists in the same task (`dissociate_ended_sessions`, `backend/accounts/tasks.py:21-24`) | `test_token_retention.py` |
| `RetentionPolicyVersion` (GET/PATCH `/retention-policies/`) | FALTANTE | `backend/privacy/models.py` (no model) |
| `RetentionRun` receipt (unique per policy/date, counts, failures), `/retention-runs/` | FALTANTE: `last_run_at`/`records_processed` are hard-coded `None` (`backend/privacy/retention.py:23-35`) | R1 |
| Identifiable location 30 days (config 7–90), redaction also in rejected payloads | FALTANTE: no job touches GPS of events, tracks or payloads | grep `backend/` (no location retention) |
| Backups expire after 35 days | FALTANTE here; belongs to the deploy | #18 |
| Holds (owner, reason, scope, review expiry) | FALTANTE | model |
| Missing calendar/policy → failed receipt, never fake success | FALTANTE (no receipt at all) | — |
| W61 read-only screen | exists (`web/src/regulatory/retention/RetentionPage.tsx`) | R1; no Vitest |

## Diagram

```mermaid
sequenceDiagram
  actor R as Regulatory / Admin (W61)
  participant API as GET /api/v1/retention/
  participant B as Celery beat (03:30 UTC)
  participant W as worker
  R->>API: overview
  API-->>R: nightly_at, timezone, rows[code, period_days, action, last_run_at=null, records_processed=null]
  B->>W: accounts.tasks.prune_ended_token_pairs
  W->>W: delete ended token families > 90 d; unlink session audit > 365 d
  Note over W: result only in the auth event log, no receipt row
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W61 | open | `GET /retention/` (`RetentionPage.tsx:22-30`) | two rows: `auth_token_pairs` 90 d delete, `session_audit` 365 d unlink | — | COMPLETO-RECORRIDO API (R1, R2); UI NO VERIFICADO (G4) |
| 2 | (system) | nightly prune | beat `prune-ended-token-pairs` | families deleted, audit unlinked | 3 | COMPLETO-AUTO (`test_token_retention.py`); on the stack the task is registered in beat, no run seen yet |
| 3 | W61 | read last run and receipt | none | — | — | FALTANTE (G1) |
| 4 | W61 | change a period, add a hold | none | — | — | FALTANTE (G2, G3) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

- **R1:** `demo-regulatory` `GET /retention/` → 200, `Cache-Control: private, no-store`, body `{"nightly_at": "03:30", "timezone": "UTC", "rows": [{"code": "auth_token_pairs", "period_days": 90, "action": "delete", "last_run_at": null, "records_processed": null}, {"code": "session_audit", "period_days": 365, "action": "unlink", "last_run_at": null, "records_processed": null}]}`.
- **R2:** `demo-admin` → 200; `demo-supervisor` → 403.
- **R3:** `docker logs wbflows-beat-1` lists the task `accounts.tasks.prune_ended_token_pairs`; the worker log shows no run yet (the stack has not passed 03:30 UTC since it started). Read only.

## Lists, states and validations
- Periods come from settings: `AUTH_TOKEN_PAIR_RETENTION_DAYS` 30–365 (default 90), `AUTH_SESSION_AUDIT_RETENTION_DAYS` ≥ max(180, token days) (default 365), checked at startup (`backend/config/settings/base.py:142-155`).
- W61 shows the hour in the server's Celery time zone (UTC), not the organization's (America/Merida on the demo org).

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_comparison_retention_w56_w61.py::test_retention_lists_the_real_jobs_and_needs_access_log_read`, `test_token_retention.py` (41) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | pass (part of a 171/171 run) |
| Web | none for `web/src/regulatory/retention/` | — | no tests (G4) |

## Gaps found in this flow
- **REG-05-G1:** no run receipt. `last_run_at` and `records_processed` are always null (`backend/privacy/retention.py:23-35`); the prune result goes only to the auth event log (`token_retention.py:89-93`). A regulator cannot prove the nightly run happened. Blocks: integral test no; production yes for an audit. Destination: #120 (already in scope: `RetentionRun` receipt per run, failed receipt when it fails).
- **REG-05-G2:** identifiable location is kept forever: no job minimizes GPS in events, tracks or rejected payloads after 30 days. Blocks: integral test no; production yes (privacy). Destination: #120 (already in scope; first decide the period, see questions).
- **REG-05-G3:** no policy versions and no holds; periods change only through environment variables and a restart. Blocks: no. Destination: #120.
- **REG-05-G4:** no Vitest for W61. Blocks: no. Destination: #431.
- **REG-05-G5:** W61 is guarded by `access_log.read`, not by a retention permission (`backend/privacy/views.py:621`, `web/src/regulatory/routes.tsx`). Blocks: no. Destination: #120 (`retention.manage` / read code when policies exist).
- **Data left on `wbflows`:** none (read only).

## Questions for the owner
- Location retention: 30 days for precise coordinates (the #120 default) is short for entomology history. Should precise GPS be kept longer for ovitrap and release points (which are not personal), and minimized only for courier tracks?
- Should the nightly time be shown and run in the organization's time zone?
