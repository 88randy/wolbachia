# LAB-11: lab methods, QA and reception policy configuration

- **Roles:** admin (`lab_method.manage`, `lab_method.verify`, `incident.manage_type`); entomologist reads methods and the QA policy (`lab_method.read`); supervisor: 403.
- **Goal:** the lab names its procedures as versioned methods (what each supports: viability, rejection, independent QA, paddle reuse, Wolbachia), a second action verifies or withdraws each version, the QA policy picks the tolerances and the verified methods for recounts and paddle reuse, and the reception policy picks the incident types opened for missing bags or bags without a reading. Without this, recounts (LAB-04), paddle reuse (LAB-05) and reception incidents (LAB-01-G1) cannot run.
- **Priority:** P2.
- **Status:** FALTANTE. There is no web screen for any of the three (12-01 audit confirmed; `docs/flows/inventory.md` orphan list, `backend/lab/urls.py:20-46`). The whole API is COMPLETO-RECORRIDO (M0–M6, Q0–Q3, R0–R2).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (no screen)
  participant API as /api/v1
  A->>API: POST /lab-methods/ {code, name, procedure, reference, effective_from, supports_*}
  API-->>A: 201 version 1, availability unverified
  A->>API: POST /lab-methods/{id}/versions/{v}/verify/ {expected_revision, reference}
  API-->>A: 201; availability available
  A->>API: POST /lab-methods/{id}/versions/ (new revision) / …/withdraw/
  A->>API: POST /lab-qa-policy/versions/ {expected_revision, absolute_tolerance, relative_per_100, qa_method_version, reuse_method_version}
  A->>API: POST /lab-reception-incident-policy/versions/ {expected_revision, missing_type_version, no_reading_type_version}
  Note over API: LAB-04 claims, LAB-05 reuse and LAB-01 reception incidents read these
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | — | list and read methods | `GET /lab-methods/`, `GET /lab-methods/{id}/versions/` | availability `unverified`, `available`, `not_current`, `withdrawn` | 2 | FALTANTE in web; API COMPLETO-RECORRIDO (M0, M4) |
| 2 | — | create a method | `POST /lab-methods/` | version 1 unverified | 3 | FALTANTE in web; API (M1, M2) |
| 3 | — | verify a version | `POST /lab-methods/{id}/versions/{v}/verify/` | `available` | 4 | FALTANTE in web; API (M3) |
| 4 | — | publish a new revision, withdraw | `POST /lab-methods/{id}/versions/`, `…/withdraw/` | old → `not_current`; withdrawn → `withdrawn` | — | FALTANTE in web; API (M5, M6) |
| 5 | — | set the QA policy | `GET /lab-qa-policy/`, `POST /lab-qa-policy/versions/` | revision 1, `qa_availability: configured` | LAB-04, LAB-05 | FALTANTE in web; API (Q0–Q3) |
| 6 | — | set the reception incident policy | `GET /lab-reception-incident-policy/`, `POST …/versions/` | revision 2 | LAB-01 | FALTANTE in web; API (R0–R2) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a5/lab11.py`. Web session users.

- **M0:** entomologist lists methods → 1 (`WOLB-QPCR-01`, seed). Supervisor → 403.
- **M1:** entomologist create → 403. Admin without `code` → 400 `required`; empty procedure → 400 `blank`.
- **M2:** admin creates `WBF-QA-…` (supports independent QA and paddle reuse, effective 5 minutes ago) → 201 revision 1, `availability: unverified`. Same code → 409 `lab_method_code_reserved`.
- **M3:** entomologist verify → 403. Admin verify → 201 decision `verify`. Same `expected_revision` again → 409 `lab_state_conflict`. The same admin created and verified it.
- **M4:** versions → revision 1 `available`.
- **M5:** method `WBF-WD-…`: verify revision 1, publish revision 2 → 201 `unverified`; revision 1 becomes `not_current`. Publish with `code` → 400 `unknown_field`.
- **M6:** verify then withdraw revision 2 → 201; availability `withdrawn`.
- **Q0:** policy before → revision 0, `availability: unavailable`, `qa_availability` and `reuse_availability` `unconfigured`.
- **Q1:** policy pointing to `WOLB-QPCR-01` (no QA capability) → 409 `lab_method_capability_required`. Entomologist write → 403. `relative_per_100: 101` → 400 `max_value`.
- **Q2–Q3:** admin sets tolerance 10 / 10 % with `WBF-QA-…` for both QA and reuse → 201 revision 1; stale revision → 409; read → `configured`.
- **R0:** reception policy: entomologist → 403; admin → revision 1 (written at 22:43 today by `demo-admin`, before this replay, both types = `other`).
- **R1:** unknown type UUIDs → 404.
- **R2:** republish with the same types → 201 revision 2; stale → 409 `lab_state_conflict`.

## Lists, states and validations
- Methods: paged lists; a version is usable only when it is the current effective version, has procedure and reference, a `verify` decision on its exact content hash and the needed capability (`backend/lab/methods.py:19-47`). Counting without a method stays possible (LAB-02).
- QA policy: singleton with revisions; tolerances 0..2^53-1 and 0..100; method capability checked (`backend/lab/independent_qa/services.py:298-341`).
- Reception policy: incident type versions of the organization; revisions with CAS.
- Every write uses `expected_revision`; 409 `lab_state_conflict` returns `current_revision`.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two admins edit | 409 `lab_state_conflict` with `current_revision` | M3, Q2, R2 |
| Policy changed while a recount is open | recount or adjudication → 409 `lab_qa_policy_changed` | LAB-04 R4 |
| Method withdrawn | not usable (`lab_method_unverified`) | M6; `methods.py:36-46` |
| Permission missing | 403 | M0, M1, Q1, R0 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | none (no screen) | — | — |
| Backend | `test_lab_api_114.py`, `test_lab_reception_114.py`, `test_lab_policy_114.py`, `test_lab_recounts_b_19.py` | pytest in `wbflows-api-1`, DB `wbf_a` | all pass (264 passed in the 15-file run) |

## Gaps found in this flow
- **LAB-11-G1:** no web screen for lab methods, method verification, the QA policy or the reception incident policy (`docs/flows/inventory.md` orphan list: `lab-methods`, `lab-qa-policy`, `lab-reception-incident-policy`; #162/#163 closed backend-only). Without the QA policy no recount can be claimed (LAB-04-G2); without the reception policy missing bags open no incident (LAB-01-G1). Blocks integral test: yes (needs an API step or a seed). Production: yes. Destination: new issue (lab configuration screen), or seed defaults for the pilot plus #431 checklist.
- **LAB-11-G2:** the same admin can create and verify a method version (M2–M3); there is no four-eyes rule. Blocks: no / no. Destination: owner question.
- **LAB-11-G3:** demo ships no QA policy and no method with `independent_qa`/`paddle_reuse`; the reception policy on `wbflows` was set by API today, not by the seed. Blocks integral test: yes. Destination: #431 checklist (seed or setup step).

## Data left on `wbflows`
- Methods `WBF-QA-…` (revision 1 verified, QA + reuse) and `WBF-WD-…` (revision 1 not current, revision 2 withdrawn).
- QA policy revision 1 (10 / 10 %, QA and reuse method `WBF-QA-…`). This enables recount claims for everyone on `wbflows`.
- Reception incident policy revision 2 (same types as revision 1, `other` for both).

## Questions for the owner
1. Who in the client's lab names and approves procedures? Should approval need a second person?
2. Which tolerance decides a third count: 10 eggs or 10 % (defaults), or other values?
3. Which incident types should a missing bag and a bag without reading open?
