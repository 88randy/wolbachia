# New issue draft (not published)

**Title:** [Web] Lab QA and configuration screens: W36 recount entry and adjudication, W37 paddle actions, W38 shipment create/void, W41 material requests, lab methods and policies

**Why a new issue:** the backend for all of this landed with #162/#163 (closed, backend only) and the lab PRs; no open issue owns the web side. #457 covers larval screens and reporting, not lab QA. #431 only verifies. Five flows need these screens: [LAB-04](../lab-04-recounts.md), [LAB-05](../lab-05-paddle-reuse.md), [LAB-06](../lab-06-uieb-shipment.md), [LAB-09](../lab-09-material-requests.md), [LAB-11](../lab-11-lab-configuration.md) (plus [LAB-01](../lab-01-bag-reception.md) for the reception policy).

## 1. Context
- The flows map (2026-12-07, base master 4c6456d0) walked the lab QA chain through the API and it works: method versions, verification, QA policy, recount claim, independent count, adjudication, paddle registration and reuse, UIEB shipment create and void.
- The web covers only part of it:
  - W36 lists and claims recounts; it cannot record the independent count or adjudicate (`web/src/lab/LabRowActions.tsx:13-36`). LAB-04-G1.
  - W37 is list-only (`web/src/lab/W37Page.tsx`). LAB-05-G1.
  - W38 is list-only; `web/src/lab/lab-lists.ts:102-113` is its only call. LAB-06-G2.
  - W41 is list-only; `web/src/lab/lab-lists.ts:126-137` is its only material-request call. LAB-09-G2. The design's "what for" and request document are not stored (`backend/lab/shipments/models.py:57-66`). LAB-09-G3. It has no Vitest test. LAB-09-G5.
  - No screen exists for lab methods, the QA policy or the reception incident policy (`backend/lab/urls.py:28-40`, inventory orphan list). LAB-11-G1, LAB-01-G1.
- Effects today: no recount can be claimed without an API step (`lab_qa_configuration_unavailable`, LAB-04-G2); missing bags open no incident (`lab_configuration_unavailable`, LAB-01-G1); no shipment can be created and no material request registered, notified or delivered from the web.

## 2. Objective
An entomologist (or the profile the owner names) can run the lab QA cycle and configure it from the web, without API calls or the Django shell.

## 3. Scope and out of scope
In scope:
- **W36:** list of recount requests (`GET /recount-requests/`); record the independent count (`POST /bags/{id}/recount/`) with the independence attestation (`POST /recounts/{id}/independence-attestations/`); adjudicate a third count (`POST /recounts/{id}/adjudicate/`). Count and recount side by side, history keeps every attempt (`docs/web-screens.md:72`).
- **W37:** register a paddle (`POST /egg-paddles/`), bind it (`POST /egg-paddles/{id}/bindings/`), record a reuse (`POST /egg-paddles/{id}/reuses/`, `GET .../reuses/`); a third use is not offered (`docs/web-screens.md:73`).
- **W38:** create a shipment from selected sources and a cutoff (`POST /uieb-shipments/`), detail (`GET /uieb-shipments/{id}/`), void with reason (`POST /uieb-shipments/{id}/void/`).
- **Lab configuration:** lab methods and versions, verify and withdraw a version (`/lab-methods/*`); QA policy versions (`/lab-qa-policy/`, `POST /lab-qa-policy/versions/`); reception incident policy versions (`/lab-reception-incident-policy/`, `POST .../versions/`).
- **W41:** register a request (`POST /material-requests/`), record the CENAPRECE notification with date, folio and verified upload (`POST /material-requests/{id}/cenaprece-notification/`), deliver with a signature upload (`POST /material-requests/{id}/deliver/`, refused until a notification exists) and void with reason (`POST /material-requests/{id}/void/`). Add the "purpose" and request document fields the design shows (LAB-09-G3).
- Vitest for every new action, and for the W41 list, states and quick view (LAB-09-G5), and screenshots at 1440/1024, light/dark (homologation gate).

Out of scope:
- Annex VI preview and download (#457, after the format is verified).
- Who holds `shipment.create/void` and `material_request.create|notify|deliver|void` (#431 role decision, PEO-05-G2, LAB-09-G1, LAB-09-G4); this issue uses whatever profile the owner picks.
- `shipment.rfc_transfer` and the RFC column (#120).
- Seeding a QA policy and method for the pilot (#431 prerequisite).
- Changes to the adjudication rule (LAB-04-G3, owner question).

## 4. Data model
Reuse the existing lab models behind the endpoints above. **[ASSUMPTION]** no backend change is needed for W36, W37, W38 and the configuration screens; the flow replays used the endpoints as they are. The W41 "purpose" and request document fields (LAB-09-G3) are not stored today, so they need a small backend change (fields on the material request); confirm the field list with the owner (LAB-09 questions) before building.

## 5. Contract (API/interfaces)
- Only existing endpoints (listed in section 3), through `packages/api-client`. No new routes.
- Errors are `code` + `params`, translated through `packages/i18n` (es-MX, en).
- **[ASSUMPTION]** the configuration screens need routes and W codes; none exist in `docs/web-screens.md`. Proposal: under `/lab/settings/...`, with new W codes added to `docs/web-screens.md` in the same PR.

## 6. Behaviour
- Screens follow the kit list/record templates.
- Every write sends the expected revision and shows a 409 as "changed by someone else".
- Void requires a reason (backend minimum length); nothing is deleted.
- A method version must be verified before a policy can point to it; the screen explains a blocked state and who can unblock it.
- Recount entry never shows the first count to a reader who may still count (blind QA); it shows it after adjudication or disclosure, as the API allows.

## 7. Edge cases and errors
- Claim on a bag already disclosed to the reader: `lab_recount_disclosed` with its message.
- No QA policy: the claim action is disabled with the reason and a link to the QA policy screen.
- Third count when the only eligible person already saw the number (LAB-04-G5): explicit message.
- Paddle with lot-tracked identity: `lab_paddle_identity_unproven` explained (LAB-05-G2).
- Shipment void after it was sent: the API answer is shown as is.
- W41 delivery before a CENAPRECE notification exists: the action is disabled with the reason; a delivered request keeps its signed stock movement when voided.
- Permission missing: action hidden; allowed but blocked by state: disabled with reason.

## 8. Acceptance criteria
- [ ] W36 records an independent count, an attestation and an adjudication against the real API (Vitest + one replay noted in the PR).
- [ ] W37 registers, binds and reuses a paddle; a third use is not offered.
- [ ] W38 creates, opens and voids a shipment.
- [ ] W41 registers a request, records the notification, delivers with a signature and voids; delivery is blocked until the notification exists; the purpose and request document are stored.
- [ ] Lab methods, QA policy and reception incident policy can be created, versioned, verified and withdrawn from the web.
- [ ] LAB-04, LAB-05, LAB-06 (create/void), LAB-09 and LAB-11 flow files move from FALTANTE to COMPLETO-RECORRIDO.
- [ ] Screenshots pass the kit checklist; no raw i18n keys.

## Notes
- Source gaps: LAB-04-G1, LAB-05-G1, LAB-06-G2 (create/void), LAB-09-G2, LAB-09-G3, LAB-09-G5, LAB-11-G1, LAB-01-G1 (screen part). Evidence in each flow file.
- Owner questions that affect behaviour but not the screens: LAB-09 (do third-party requests exist, which profiles register, notify and deliver), LAB-04-G3 (adjudicated value in W53), LAB-05-G3 (`inventory.reconcile` for reuse), LAB-11-G2 (four-eyes on method verification), LAB-06 (Annex VI format, RFC required).
- Could be split into three PRs: W36/W37/W38 actions, W41 actions, and lab configuration.
