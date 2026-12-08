# Flows map: gaps

Prioritized list of what the flow files found missing or broken. Base: master 4c6456d0, walked on the isolated stack `wbflows` on 2026-12-07.

## How to read this page
- **Gap:** something a flow needs that does not work, does not exist in one of the apps, or contradicts the spec (`docs/web-screens.md`, CLAUDE.md rules). A rule that works as designed but needs a setup step is not a gap; it goes to section 3.
- **ID:** `<FLOW>-G<n>`, as written in the flow file's "Gaps" section. One root cause seen in several flows is one row listing every ID. `PILOT-n` are the gaps of the pilot flow ([ovitrap-check.md](ovitrap-check.md)).
- **Status vocabulary** of the flows: see [README.md](README.md#status-legend) (COMPLETO-AUTO, COMPLETO-RECORRIDO, PARCIAL, ROTO, FALTANTE, NO VERIFICADO).
- **Blocks the integral test:** the #431 journey cannot pass with the default roles and seed. **Blocks production:** the product should not go live with it.
- **Order:** within each section, safety first, then data integrity, then privacy and legal, then usability.
- **Destinations.** The open-issue count must go down (CLAUDE.md), so:
  1. a gap that fits the scope of an open issue becomes a checklist item there ([drafts/](drafts/README.md), not published);
  2. defects found before release go to #431, whose rule is "every finding is fixed in its own small PR";
  3. a new issue is proposed only for scope no open issue covers (three drafts, one of them conditional);
  4. "owner question" means the fix depends on a decision; the question is in the flow file;
  5. "backlog" means no issue now. A backlog line marked **(prod)** was flagged as a production concern by its flow file, but not as a blocker.
- Not listed as gaps: the release-points 500 (fixed on `develop`, see section 6) and phone sign-out ACC-04 (in progress on branch `develop-mobile-logout`).

## 1. Blocks the integral test (#431)

| ID | Flow | What breaks | Evidence | Blocks prod? | Destination |
|---|---|---|---|---|---|
| FLT-03-G1 | [FLT-03](flt-03-services-safety-hold.md) | W30 cannot discard a severe motorcycle hold: it sends only reason and revision, so a false alarm can end only by accepting it and then clearing the fault | `web/src/operations/reviews/use-review-command.ts:127`; API 409 `safety_disposition_required` (replay L1) | yes | #431 |
| SUP-07-G1, ACC-09-G1, PEO-03-G2, PEO-04-G4, ADM-07-G1 | [SUP-07](sup-07-incidents.md), [ACC-09](acc-09-notifications.md), [PEO-03](peo-03-trainings.md), [PEO-04](peo-04-evaluations.md), [ADM-07](adm-07-notification-producers.md) | incident notices (created, escalated, reassigned, closed) and training notices (certificate expiry, third low result) stop at intent rows; no web or phone inbox ever gets them | `backend/incidents/notices.py:169-177`; `backend/people/notices.py:220-258` | yes | #431 |
| ACC-02-G1, ADM-07-G3 | [ACC-02](acc-02-password-reset.md), [ADM-07](adm-07-notification-producers.md) | users created in W48 get no `User.email`: they cannot reset their password and would get no critical-alert email | `backend/accounts/personnel_services.py:240-262`; `backend/accounts/reset_emails.py:108` | yes | #431 |
| INV-03-G1, INV-01-G1 | [INV-03](inv-03-lot-conditions.md), [INV-01](inv-01-supply-catalog.md) | a lot with a temperature or humidity breach can never be released: the incident type it needs (`blocker_kinds == ["lot_dispatch"]`) cannot be created, and the W8 chooser offers types that never qualify | `backend/incidents/automatic.py:96-104`; `backend/incidents/serializers.py:434-436`; `backend/inventory/option_selectors.py:142-158` | yes | #431 |
| INV-11-G1, LAB-07-G3 | [INV-11](inv-11-write-offs.md), [LAB-07](lab-07-lab-write-offs.md) | W17 and W39 never bind the RPBI receipt to the prepared write-off, so every biological lot write-off and bag disposal fails with 409 `supply_evidence_required`; the Vitest mocks the call and hides it | `web/src/inventory/allocation/write-off-draft.ts:95-121`; `web/src/inventory/allocation/allocation-intent.ts:146-155`; `backend/inventory/allocations/evidence.py:35-43` | yes | #431 |
| INV-07-G1, INV-08-G2 | [INV-07](inv-07-reception.md), [INV-08](inv-08-discrepancies.md) | one unknown label scanned at reception creates a discrepancy that can never close, and its hold blocks every later receipt of that lot at that place (blocks the test only if the tester scans an unknown label) | `backend/inventory/transfers/resolutions.py:183-187,250,286-291`; replay DIF-0002 → 409 `transfer_resolution_incomplete` | yes | #431, after the owner picks a disposition for extras |
| LAB-02-G1, DSH-01-G1 | [LAB-02](lab-02-egg-count.md), [DSH-01](dsh-01-entomology-dashboard.md) | blind QA silently hides other authors' counts from every entomologist: two entomologists see different W35 and W53 totals, with no "hidden" note | `backend/lab/independent_qa/selectors.py:154-173`; `backend/analytics/entomology_selectors.py:109-115` | yes, unless intended | #431 (owner decision on blind scope, plus a "hidden by QA" note) |
| LAB-04-G1, LAB-05-G1, LAB-06-G2, LAB-11-G1, LAB-09-G2, LAB-09-G3, LAB-09-G5 | [LAB-04](lab-04-recounts.md), [LAB-05](lab-05-paddle-reuse.md), [LAB-06](lab-06-uieb-shipment.md), [LAB-11](lab-11-lab-configuration.md), [LAB-09](lab-09-material-requests.md) | lab screens missing: W36 has no recount entry or adjudication, W37 no paddle actions, W38 no create or void, W41 no register, notify, deliver or void (and no "purpose" or request document fields, no Vitest), and there is no screen for lab methods, the QA policy or the reception incident policy | `web/src/lab/LabRowActions.tsx:13-36`; `web/src/lab/W37Page.tsx`; `web/src/lab/lab-lists.ts:102-113,126-137`; `backend/lab/urls.py:25-44` (no web caller); `backend/lab/shipments/models.py:57-66` | yes | new issue: [drafts/new-lab-qa-config-screens.md](drafts/new-lab-qa-config-screens.md) |
| REG-01-G1, REG-03-G1 | [REG-01](reg-01-official-exports.md), [REG-03](reg-03-data-transfers.md) | W57 never sends `purpose`, so no web export carries an RFC, even under a live authorization | `web/src/regulatory/exports/use-official-export.ts:52-58`; `backend/privacy/exports.py:248` | yes | #120 |
| PEO-02-G1, PEO-01-G2 | [PEO-02](peo-02-person-record.md), [PEO-01](peo-01-users.md) | the RFC cannot be entered or edited from the web (no caller of `PATCH /users/{id}/`), so "Show" never appears | `web/src/people-admin/people-requests.ts:6-15` | yes | #120 (RFC part); rest of PEO-01-G2 backlog |
| PEO-02-G2 | [PEO-02](peo-02-person-record.md) | no environment has KMS keys: every RFC write and reveal answers 503 `rfc_key_unavailable` | replay R3 in the flow file | yes | #18 |
| PEO-05-G2, LAB-06-G1, LAB-09-G1 | [PEO-05](peo-05-roles-matrix.md), [LAB-06](lab-06-uieb-shipment.md), [LAB-09](lab-09-material-requests.md) | six codes required by views (`material_request.create/deliver/notify/void`, `shipment.create/void`) are in no profile, and no admin can grant them, so W38 and W41 writes are unreachable | `backend/lab/shipments/views.py:82-83,122-125`; `backend/organizations/services.py:295-306`; `backend/organizations/defaults.py:125,241` (only `material_request.read`) | yes | #431 |
| FLD-19-G1 | [FLD-19](fld-19-phone-training.md) | a courier cannot read their own certificates or evaluations: the P30 refresh needs office read codes, and there is no own-records rule | `mobile/src/features/training/projection-state.ts:244-245`; `backend/organizations/defaults.py:172-185` | yes | new issue: [drafts/new-courier-own-records-read.md](drafts/new-courier-own-records-read.md) |
| FLD-10-G1, REL-04-G2, REL-02-G1, FLD-02-G1, INV-09-G2, INV-08-G1, REL-05-G1, REG-06-G2, LAB-06-G4, LAB-09-G4, POR-02-G3, SUP-02-G1, SUP-03-G2, SUP-04-G3, SUP-09-G2, DSH-02-G1, DSH-03-G5, DSH-04-G1, FLT-01-G3, GEO-01-G2, GEO-02-G3, DSH-01-G2 | [FLD-10](fld-10-record-release.md), [REL-04](rel-04-plan-release.md), [REL-02](rel-02-permits.md), [FLD-02](fld-02-supply-receipt.md), [INV-09](inv-09-courier-assignment.md), [INV-08](inv-08-discrepancies.md), [REL-05](rel-05-release-devices.md), [REG-06](reg-06-portal-settings.md), [LAB-06](lab-06-uieb-shipment.md), [LAB-09](lab-09-material-requests.md), [POR-02](por-02-portal-downloads.md), [SUP-02](sup-02-live-shifts.md), [SUP-03](sup-03-quadrant-assignment.md), [SUP-04](sup-04-weekly-schedule.md), [SUP-09](sup-09-quadrant-closure.md), [DSH-02](dsh-02-prevalence.md), [DSH-03](dsh-03-operations-dashboard.md), [DSH-04](dsh-04-comparison.md), [FLT-01](flt-01-motorcycles.md), [GEO-01](geo-01-quadrant-map.md), [GEO-02](geo-02-quadrant-version.md), [DSH-01](dsh-01-entomology-dashboard.md) | default profiles do not match `docs/web-screens.md`: only the admin can plan releases and register permits; the coordinator lacks schedule, shift, motorcycle, sample and closure codes; the entomologist lacks `quadrant.read`; the warehouse cannot close W14 discrepancies, plan W15 or open W47; regulatory cannot manage the portal or open W38 or W41; `portal.read` guards no view or download | `backend/organizations/defaults.py:256-275` (coordinator), `:276-285` (warehouse), `:287-294` (regulatory), `:300-303` (entomologist); `web/src/releases/routes.tsx:18-19` | depends on the owner | #431: one owner decision on the role matrix, then the seed defaults |
| COM-01-G1 | [COM-01](com-01-community.md) | a complaint cannot be linked to an incident from the web: W52 never sends `incident_id`, and the promoter lacks `incident.read` (blocks if the script includes the link) | `web/src/community/use-activity-form.ts:52-60` | yes | #431, after the owner question |
| INV-05-G2, INV-06-G2 | [INV-05](inv-05-labels.md), [INV-06](inv-06-transfer-dispatch.md) | a W19 lot label (`wbf:1:lot:<uuid>`) reads "No reconocido" in the W12 scan, so "dispatch by scan" fails (workaround: pick from the list) | `web/src/scan/scanned-code.ts:4-6`; `web/src/labels/label-kinds.ts:21` | yes | #454 |
| FLD-04-G2, FLD-06-G1 | [FLD-04](fld-04-place-ovitrap.md), [FLD-06](fld-06-replace-ovitrap.md) | the demo has no free printed ovitrap labels, so the typed OVT code path of P13 and P15 cannot be walked | `/field/ovitrap-labels/` returns an empty list on the seed; `backend/ovitraps/labels.py:43-53` | no | #454 (to-label queue); setup step in section 3 |
| POR-01-G1, ADM-03-G3 | [POR-01](por-01-portal.md), [ADM-03](adm-03-api-keys.md) | with k = 10 the demo portal and the institution API publish no non-zero figure, and one small past cell withholds the lifetime totals forever | `backend/privacy/portal.py:198-199,214` | yes | #431 (owner decision on threshold and totals period) |
| ADM-06-G2 | [ADM-06](adm-06-new-organization.md) | a new organization has no incident types, lab policies, bands or quadrants, and nothing lists what is still missing (blocks if the script creates an organization) | replay in the flow file (0 incident types, 0 lab policies) | yes | #431 |

## 2. Blocks production (not the integral test)

| ID | Flow | What breaks | Evidence | Blocks prod? | Destination |
|---|---|---|---|---|---|
| FLD-14-G1, FLD-14-G2 | [FLD-14](fld-14-emergency.md) | an accident saved before the shift opens never becomes an incident (no scope; W30 cannot accept it), and one on a shift the server does not have open is rejected `shift_not_open` | `backend/incidents/selectors.py:183-194`; `mobile/src/features/incidents/shift.ts:6-11` | yes (safety) | #431 (the flow file proposed a new issue; it is a defect, so it goes to the pre-release list) |
| SUP-08-G1 | [SUP-08](sup-08-incident-types.md) | the `quadrant_closure` and `dispatch` holds apply only to incidents that carry a resource; quadrant-scoped incidents hold nothing | `backend/incidents/services.py:155-164` | yes | owner question, then #431 |
| SUP-09-G1 | [SUP-09](sup-09-quadrant-closure.md) | after closing, a new quadrant version or point is still accepted and silently reopens the quadrant; the phone feed says `is_closed false` | `backend/geography/views.py:157-266` | yes | owner question, then #431 |
| FLD-08-G1 | [FLD-08](fld-08-remove-ovitrap.md) | an unrecovered removal outside a closure reaches nobody: no incident, no notice, "Resolve" only in W33 | `backend/ovitraps/lifecycle/services.py:166-180` | yes | owner question, then backlog |
| GEO-02-G1, GEO-02-G2 | [GEO-02](geo-02-quadrant-version.md) | overlapping quadrants and blocks are accepted, and blocks are not checked against a shrunk quadrant, so counts by block become ambiguous | `backend/geography/services.py` (`_check_block_geometry` checks containment only) | yes | owner question, then #431 |
| SUP-06-G1 | [SUP-06](sup-06-interventions.md) | an intervention cannot be voided or corrected, and a double submit stores a duplicate (no command id) | `backend/geography/decisions/views.py:29-33` | yes | #431 |
| GEO-04-G1, FLD-03-G1 | [GEO-04](geo-04-offline-tiles.md), [FLD-03](fld-03-day-plan.md) | no producer for `map_manifests` exists, so `map_manifest_ready` is always false and the rule "departure requires an offline map" cannot be enabled; the phone coverage check is dead code (tiles themselves load from the static extract) | `backend/field_sync/producers.py:23,136`; `mobile/src/features/day/map-coverage.ts:47` | yes, if the rule is wanted | owner question, then [drafts/new-offline-map-manifest.md](drafts/new-offline-map-manifest.md) (conditional) |
| FLD-24-G1, ADM-05-G1, FLD-25-G3 | [FLD-24](fld-24-app-update.md), [ADM-05](adm-05-phones.md), [FLD-25](fld-25-phone-settings.md) | no published or minimum version, APK storage, download endpoint, W67 section or phone update check; P31 always says "unavailable" | `web/src/devices/` (phones list only); `mobile/src/screens/settings/settings-service.ts:11,37` | yes | #146 |
| FLD-24-G2 | [FLD-24](fld-24-app-update.md) | CI builds only a debug APK; no signing, fixed versionCode | `.github/workflows/mobile-apk.yml`; `mobile/app.json` | yes | #146 |
| ACC-05-G1 | [ACC-05](acc-05-lost-phone.md) | no web action blocks a lost phone; after W49 revokes sessions the same phone signs in again with the password | `POST /devices/{id}/revoke/` has no caller; `web/src/devices/PhonesPage.tsx` is read-only | yes, if the password leaks | #146 |
| REL-03-G1 | [REL-03](rel-03-suspend-permit.md) | the suspension response and W27 report every notice as `delivery_unavailable` although they were delivered | `backend/releases/producers.py:95`; `web/src/releases/permits/PermitNoticeTable.tsx:27` | yes (misleading) | #431 |
| REL-06-G1 | [REL-06](rel-06-release-records.md) | the W46 "in review" link counts decided items too (19 shown, 3 pending) | `web/src/releases/records/ReleasesInReview.tsx:22-26` | yes (misleading) | #431 |
| LAB-07-G2 | [LAB-07](lab-07-lab-write-offs.md) | lab blockers are untranslated ("Unrecognized blocker… request warehouse review") and the envelope names the warehouse as the unblocking role | `web/src/inventory/inventory-fields.ts:45`; `backend/inventory/exceptions.py:19` | yes (usability) | #431 |
| FLD-13-G1, FLT-02-G5 | [FLD-13](fld-13-phone-incident.md), [FLT-02](flt-02-responsibility-letters.md) | couriers hold `incident.read` and `motorcycle.read`: a courier token can list and read every incident of their center (other couriers' descriptions and evidence metadata) and every responsibility letter of a motorcycle in scope (other people's names and notes) | `backend/incidents/views.py:87-91`; flow file FLT-02 (P) | yes (privacy) | #431 (security review: least privilege for courier reads) |
| REG-04-G4 | [REG-04](reg-04-access-log.md) | `/access-log/` and `/export-log/` answers have no `Cache-Control: no-store`, unlike ARCO, transfers and retention | `backend/privacy/views.py:94,274` (the views that do it) | yes (low) | #431 (security review) |
| ACC-06-G1, ACC-06-G2, ACC-06-G3 | [ACC-06](acc-06-privacy-notice.md) | privacy notice: no web or phone UI, no API or screen to publish a version, no seed | `docs/decisions.md` row 205; inventory orphan list | yes, if the law requires it | #120 |
| REG-02-G1, REG-02-G2, REG-02-G3, REG-02-G4 | [REG-02](reg-02-arco.md) | ARCO: calendar instead of business days, no extension or reminders, status overwrites the row with no history, received date cannot be entered and may be in the future | `backend/privacy/views.py:88-90,348,354-380`; `web/src/regulatory/arco/ArcoDeadline.tsx:7` | yes (legal) | #120 |
| REG-03-G2, LAB-06-G3 | [REG-03](reg-03-data-transfers.md), [LAB-06](lab-06-uieb-shipment.md) | `shipment.rfc_transfer` is in no profile, so a UIEB shipment can never carry an RFC | `backend/privacy/selectors.py:12,23-28` | yes, if UIEB needs the RFC | #120 |
| REG-04-G1, REG-04-G2 | [REG-04](reg-04-access-log.md) | the access log records only `user.*` actions (not ARCO, transfers, keys, device revokes) and has no export | `backend/accounts/models.py:280-286`; `/access-log/export/` → 404 | yes (audit) | #120 |
| REG-05-G1, REG-05-G2, REG-05-G3, REG-05-G5 | [REG-05](reg-05-retention.md) | retention: no run receipt, precise location kept forever, no policy versions or holds, W61 guarded by `access_log.read` | `backend/privacy/retention.py:23-35`; `backend/privacy/views.py:621` | yes (privacy) | #120 |
| REG-06-G3 | [REG-06](reg-06-portal-settings.md) | publishing or withdrawing the portal leaves no author and no history | `backend/privacy/models.py:86-95` | yes (accountability) | #431 |
| ADM-03-G2 | [ADM-03](adm-03-api-keys.md) | API key usage (`ApiKeyEvent`) is written on every call but no endpoint or screen shows it | `ApiKeyEvent` used only in `backend/privacy/api_keys.py`, `institution_authentication.py`, `models.py` | yes (audit) | #431 |
| GEO-01-G1 | [GEO-01](geo-01-quadrant-map.md) | the web base map defaults to `tile.openstreetmap.org`, which the OSM usage policy does not allow for heavy use | `web/src/quadrants/geography/map-source.ts:1` | yes | #18 |
| ADM-06-G3 | [ADM-06](adm-06-new-organization.md) | the first admin's email invitation needs Celery and SMTP; not walked | flow file | yes | #18 |

## 3. Seed and data prerequisites for #431

Set these before the test run, or add them to the seed. Without them the steps fail for reasons that are not defects.

| Prerequisite | Why | How |
|---|---|---|
| Master includes the release-points fix | REL-04 and GEO-03 return 500 on master 4c6456d0 | milestone merge of `develop` with 10b204f7 |
| Full compose with Celery beat | escalation, notice recovery and `device.not_uploading` only run under beat (FLD-23 stack note); the first beat run escalates every overdue seed case at once (SUP-07-G2) | `docker compose up` with beat; warn the tester about the burst |
| Incident type `review-followup` | W30 "Open incident" fails with `incident_configuration_unavailable` (SUP-01-G1, SUP-08-G4) | create it in W64 |
| Incident type for lot breaches | a breached lot stays blocked (INV-03-G1) | after the #431 fix, create a type with `blocker_kinds = ["lot_dispatch"]` and zero report evidence |
| Support contact | P31 shows "No contact configured" on every phone (FLD-25-G2) | fill it in W68 |
| Intervention types | the catalog holds only "Other", so nothing counts by type (SUP-06-G4) | load spraying, fogging, larvicide… in W63 |
| Lab QA policy and a verified `independent_qa` method | recount claims fail with `lab_qa_configuration_unavailable` (LAB-02-G3, LAB-04-G2, LAB-11-G3) | API step (no screen yet) or seed |
| Lab reception incident policy | missing or no-reading bags only store `lab_configuration_unavailable` (LAB-01-G1) | API step (no screen yet) or seed |
| Portal threshold | k = 10 publishes nothing on demo data (POR-01-G1) | owner decision; a lower demo value or more demo data |
| Privacy notice (optional) | not a #431 step (ACC-06 blocks the test: no) | one version per locale, when #120 adds the publish path |
| Risk import before generating the week | tasks have no risk category without it (SUP-05-G1, SUP-04-G2) | W27 import, then W26 generate |
| Two condition readings for the day | releasing or receiving a biological lot needs them (FLD-02-G3, FLD-10-G4, INV-07-G2) | W18 at origin and destination before W15 release or W13 receipt |
| Free printed OVT labels; a free point or a `place` task | P13/P15 typed code and placement (FLD-04-G2, FLD-04-G3, FLD-06-G1) | mint and print labels in W19; create a point or a place task |
| Motorcycle with a consistent fuel history; a dedicated motorcycle for the severe check | M-DEMO-03 fuel history sends the first load to review (FLD-12-G3); the severe check blocks a shared motorcycle (FLD-01-G3) | use M-DEMO-06 for fuel; reserve one motorcycle for the severe check |
| One courier with a single-center grant | the cross-center rule cannot be seen with all-center grants (FLD-20-G3) | edit that courier's scope in W48/W65 |
| Second organization and a shared user | the W1 organization chooser (ACC-01-G2) | create them in the platform screens |
| Synthetic RFC on one test person, one live grant, KMS keys | RFC reveal and RFC export (REG-01-G3, PEO-02-G2) | after #18 provides keys and #120 the RFC field |
| One UIEB shipment | shipment search and history (ACC-08-G3) | after PEO-05-G2 is fixed |
| Piece-tracked paddle supply | only if paddle reuse is in the script (LAB-05-G2) | owner question first |
| Offline map on the phone | P10 runs without tiles otherwise (FLD-03-G1) | download `merida.pmtiles`; keep `departure_requires_offline_map = 0` |
| Location flag for biological lots | biological lots need a location with the flag `true`; new locations start as "not configured" (INV-04 note) | set the flag in the W11 form |
| Skip the download step of journey R10 | W71 and report downloads do not exist (POR-02-G1) | write it into the script; the CSV of W70 is the only export |
| Script order | INV-10-G1: run FLD-16 before INV-10; LAB-03-G2: W72 export after LAB-04 on the same bags; LAB-04-G4, LAB-07-G1: recount draws and bag disposals only after the lab day closes (next day); REG-01-G5: 10 exports per hour; PILOT-3: the seed history puts the first check in review | write it into the script |
| Overnight tasks | `prune-ended-token-pairs`, `recover_incident_notices`, `run_export_job` were not observed (ADM-07-G6) | leave the stack running overnight or trigger them |

## 4. Missing interfaces

### Endpoints with no screen
| Endpoints | Gap | Destination |
|---|---|---|
| `/lab-methods/*`, `/lab-qa-policy/*`, `/lab-reception-incident-policy/*` | LAB-11-G1, LAB-01-G1 | [new lab issue](drafts/new-lab-qa-config-screens.md) |
| `POST /bags/{id}/recount/`, `/recounts/{id}/adjudicate/`, `/recounts/{id}/independence-attestations/`, `GET /recount-requests/` | LAB-04-G1 | new lab issue |
| `POST /egg-paddles/`, `/egg-paddles/{id}/bindings/`, `/egg-paddles/{id}/reuses/` | LAB-05-G1 | new lab issue |
| `POST /uieb-shipments/`, `/uieb-shipments/{id}/void/`, `GET /uieb-shipments/{id}/` | LAB-06-G2 | new lab issue |
| `/privacy-notice/`, `/privacy-notice/acknowledgments/` | ACC-06-G1 | #120 |
| `PATCH /users/{id}/` | PEO-01-G2, PEO-02-G1 | #120 (RFC); backlog (other fields) |
| label PDFs and `label-prints` for lots, ovitraps, bags, release devices, samples | INV-05-G1, FLD-11-G2, REL-05-G4 | #454 |
| `POST /devices/{id}/revoke/` | ACC-05-G1 | #146 |
| training revoke and revocations | PEO-03-G1 | backlog (prod) |
| evaluation detail, revise, void, correction frame; rubric and notice-policy writes | PEO-04-G1, PEO-04-G2 | backlog (prod) |
| `/larval-*`, `POST /larval-module/` | LAB-10-G1, LAB-10-G2: W42 and the module switch not built | #457 |
| `POST /material-requests/`, `/material-requests/{id}/deliver|void|cenaprece-notification/` | LAB-09-G2 | new lab issue |
| `/lab-rejections/*` | not walked by a flow (inventory orphan list) | backlog |
| `/supply-types/{id}/transit-policies/`, `/material-mappings/` | not walked by a flow (inventory orphan list) | backlog |
| legacy `/analytics/entomology|operations|wolbachia-prevalence/` | replaced by `/dashboards/*`, unused | backlog (remove) |
| `PATCH` motorcycle (plate, center) | FLT-01-G2 | backlog |
| `POST /notifications/{id}/read/` from the phone | ACC-09-G5 | backlog |

### Screens or actions with no endpoint
| Screen | Gap | Destination |
|---|---|---|
| W67 published/minimum version and APK | FLD-24-G1 | #146 |
| W60 export (`/access-log/export/` → 404) | REG-04-G2 | #120 |
| W55/W56 supply and sync figures (`missing_source_endpoint`) | DSH-03-G1, DSH-04-G4 | backlog (source facts undecided) |
| W46 blocked or rejected releases | REL-06-G2 | owner question |
| W42 larval studies (no route; LAB-10-G1) | inventory §7 | #457 |
| W71 portal report downloads (no route, no endpoint; POR-02-G1) and the link to `docs/institution-api.md` (POR-02-G2) | [POR-02](por-02-portal-downloads.md) | #457 (after the owner chooses reports and format) |
| W38 Annex VI preview (no renderer) | LAB-06-G2 | #457 (format not verified) |
| W44 "New permit" shown to regulatory, who gets 403 | REL-02-G1 | #431 role decision |

### Mocks
- Web and mobile screens use no mock data (inventory finding 10).
- Tests that mock the real failure: the write-off Vitest mocks the evidence bind (INV-11-G1); `web/e2e/w-19.spec.ts` mocks the review API, so nothing crosses phone → server → web (PILOT-1).

### Flows missing in one app
- Phone: void or correct records other than ovitrap checks and lifecycle (FLD-18-G1); change a temporary password (ACC-03-G1, #146); privacy notice (ACC-06-G1, #120); own trainings and evaluations (FLD-19-G1, new issue); mark notices read (ACC-09-G5); `transfer.dispatch`/`transfer.receive` sync handlers have no phone producer (INV-06-G1); community activity for promoters (FLD-15-G3, owner question).
- Server: no record of P32 speed-lock periods (FLD-21-G2, owner question).

### Backend vs api-client / OpenAPI
- OpenAPI is current: 430 operations, equal to the URL resolver.
- `GET /portal-settings/` is typed as an array but returns one object; the web double-casts (REG-06-G4, `packages/api-client/openapi.yaml:15494-15501`, `web/src/regulatory/reg-queries.ts:228-230`). Backlog.
- Portal JSON is hand-parsed although the schemas are typed (POR-01-G3, `web/src/portal/portal-data.ts:122-139`). #376.
- Mobile casts validated local rows to client schemas with `as unknown as` (`mobile/src/features/samples/projection-contract.ts:39,72,77,102`). Backlog.
- `test_rule_contract.py` errors inside the API container because it lacks `/packages/api-client/openapi.yaml` (B3/B4 test runs). Test environment only. Backlog.

## 5. Backlog (does not block)

One line per gap. **(prod)** = the flow file flagged a production concern. "Q" = owner question in the flow file.

### Access, home and notifications
- [ACC-02-G2](acc-02-password-reset.md): reset confirm accepts unknown fields.
- [ACC-02-G3](acc-02-password-reset.md): legacy reset route still alive; already the scope of #62.
- [ACC-02-G4](acc-02-password-reset.md): a new admin's invitation is the "reset your password" email.
- [ACC-03-G1](acc-03-phone-sign-in.md): courier with a temporary password signs in on the phone, then every call is 403; #146 (provisioning procedure).
- [ACC-03-G2](acc-03-phone-sign-in.md): deactivated courier gets the generic error on P1.
- [ACC-03-G3, FLD-24-G4](acc-03-phone-sign-in.md): phones send no label, so W67 names are blank; #146.
- [ACC-05-G2](acc-05-lost-phone.md): W49 sign-out toast always reports success.
- [ACC-05-G3](acc-05-lost-phone.md): W49 does not list the person's phones.
- [ACC-07-G1](acc-07-home.md): "needs your attention" lists only critical and overdue incidents.
- [ACC-07-G2](acc-07-home.md): five of nine office profiles get an empty home.
- [ACC-07-G3](acc-07-home.md): W2 has no per-profile Vitest; #431 verification.
- [ACC-07-G4](acc-07-home.md): daily sentence and critical band not built.
- [ACC-08-G1](acc-08-search-record.md): a sampling-point hit opens W4, not the point page.
- [ACC-08-G2](acc-08-search-record.md): promoter, regulatory and government cannot search (Q).
- [ACC-09-G2, ADM-07-G2](acc-09-notifications.md): non-critical email is stored as a preference but never sent (Q).
- [ACC-09-G3](acc-09-notifications.md): relocation, permit and device notices are not clickable.
- [ACC-09-G4](acc-09-notifications.md): operation notices ignore the in-app `system` switch.
- [ACC-09-G5](acc-09-notifications.md): the phone never marks notices read.
- [ADM-05-G2, ADM-07-G4](adm-05-phones.md): only the admin holds `device.read` and gets `device.not_uploading` (Q).
- [ADM-07-G5](adm-07-notification-producers.md): `publish_incident_notices` logs ERROR with no retry (self-recovers).
- [FLD-14-G3](fld-14-emergency.md): the critical-event notice has empty params and no link to the incident.
- [REL-03-G4](rel-03-suspend-permit.md): phone text for `permit.suspended` names no permit.
- [SUP-03-G4](sup-03-quadrant-assignment.md): no notice when a quadrant is assigned or removed.
- [FLD-17-G1, LAB-01-G2, REL-03-G5, SUP-08-G3](fld-17-validate-shift.md): blocker hints name the wrong unblocking role (admin, supervisor or warehouse when another role acts).

### Field operation (phone)
- [PILOT-1](ovitrap-check.md): no automated test crosses phone → server → web.
- [PILOT-2](ovitrap-check.md): a check in review is invisible outside W30.
- [PILOT-4, FLD-23-G2](fld-23-offline-sync.md): same UUID with different content only logs a warning.
- [PILOT-5, FLD-18-G1, FLD-18-G2](fld-18-void-correct.md): no phone void for incidents, fuel, releases, samples, activities or supplies, and no supervisor void of an accepted reading (Q; a new issue only if the owner wants it).
- [FLD-01-G1, FLD-20-G2](fld-01-open-shift.md): the server accepts an empty or partial checklist (Q).
- [FLD-01-G2](fld-01-open-shift.md): W28/W29 do not show checklist answers.
- [FLD-02-G2](fld-02-supply-receipt.md): a repeated receipt with a new command id goes to review, not rejection.
- [FLD-04-G1](fld-04-place-ovitrap.md): the server does not require a placement photo.
- [FLD-06-G2](fld-06-replace-ovitrap.md): P15 code comment says the trap keeps its number.
- [FLD-06-G3](fld-06-replace-ovitrap.md): a late capture holds a chain of review items.
- [FLD-07-G1](fld-07-relocate-ovitrap.md): relocation proposals have no human code.
- [FLD-07-G2, FLD-08-G2](fld-07-relocate-ovitrap.md): a relocation or removal without a photo waits in review instead of being rejected.
- [FLD-07-G3](fld-07-relocate-ovitrap.md): a new proposal right after a rejection (Q).
- [FLD-09-G1](fld-09-supply-detail-invalid-code.md): "Report a problem" on P12 does not carry the lot.
- [FLD-10-G3](fld-10-record-release.md): every custody release waits for a supervisor accept (Q).
- [FLD-11-G2](fld-11-sample-collect.md): sample codes are typed by hand; #454.
- [FLD-11-G3](fld-11-sample-collect.md): imprecise sample rejection codes.
- [FLD-12-G1](fld-12-fuel-load.md): W21 cannot open the fuel receipt photo (prod).
- [FLD-12-G2](fld-12-fuel-load.md): a held fuel load cannot be accepted after a later one (Q).
- [FLD-12-G4](fld-12-fuel-load.md): an unknown motorcycle answers `fuel_motorcycle_mismatch`.
- [FLD-12-G5](fld-12-fuel-load.md): an accepted load stays `provisional`.
- [FLD-13-G2](fld-13-phone-incident.md): the web shows 429 `incident_in_progress` as rejected.
- [FLD-15-G1](fld-15-community-activity.md): attendance has no upper bound (prod; Q).
- [FLD-15-G3](fld-15-community-activity.md): promoters record only on the web (Q).
- [FLD-16-G1](fld-16-close-shift.md): the phone never declares supply usage (Q).
- [FLD-17-G2](fld-17-validate-shift.md): the phone reply cannot attach a photo.
- [FLD-19-G2](fld-19-phone-training.md): the certificate card shows no course name.
- [FLD-19-G3](fld-19-phone-training.md): qualification cards show no quadrant (prod).
- [FLD-20-G1](fld-20-motorcycle-change.md): a lower final odometer holds the whole shift until voided.
- [FLD-20-G4](fld-20-motorcycle-change.md): P33 does not list motorcycle changes.
- [FLD-21-G1](fld-21-track-speed-lock.md): the speed anomaly carries no distance, time or speed (prod).
- [FLD-21-G2](fld-21-track-speed-lock.md): no server record of P32 lock periods (Q).
- [FLD-23-G1](fld-23-offline-sync.md): 429 `sync_in_progress` for 3–9 s after a sync; observe on the phone in #431.
- [FLD-25-G1](fld-25-phone-settings.md): the diagnostic test event expects an outdated error.
- [GEO-04-G2, GEO-04-G3](geo-04-offline-tiles.md): no download resume; the extract is never updated.

### Supervision, scheduling and geography
- [SUP-01-G2](sup-01-review-queue.md): `source_rejected` has no label; #376.
- [SUP-01-G3](sup-01-review-queue.md): "void" wording for rejected items.
- [SUP-03-G1](sup-03-quadrant-assignment.md): reassigning a quadrant does not move its tasks (Q).
- [SUP-03-G3, REL-02-G3](sup-03-quadrant-assignment.md): courier scope is organization-wide in the seed (Q).
- [SUP-04-G1](sup-04-weekly-schedule.md): generate accepts any date without warning.
- [SUP-05-G2](sup-05-risk-import.md): `company_rule` has no generator or undo.
- [SUP-06-G2](sup-06-interventions.md): W32 type always in Spanish; blocks only as a count.
- [SUP-06-G3](sup-06-interventions.md): no dashboard shows interventions.
- [SUP-07-G3](sup-07-incidents.md): W6 has no escalated count or filter.
- [SUP-07-G5](sup-07-incidents.md): reassigning does not restart the deadline (Q).
- [SUP-08-G2](sup-08-incident-types.md): a capture with an old catalog version can only be voided.
- [SUP-09-G3](sup-09-quadrant-closure.md): plan-removals misses placements in review.
- [GEO-02-G4, GEO-03-G2](geo-02-quadrant-version.md): 24 W23/W24 cases skipped; the map editor has no tests (prod).
- [GEO-03-G1](geo-03-map-editor.md): the editor hides load errors as an empty layer (the 500 itself is fixed).
- [GEO-03-G3](geo-03-map-editor.md): no permit warning without `permit.manage` (Q).

### Inventory
- [INV-04-G1](inv-04-locations.md): a location cannot be retired; only renamed (Q: retire a closed location?).
- [INV-01-G2](inv-01-supply-catalog.md): only the admin deactivates supplies (Q).
- [INV-02-G1](inv-02-lots.md): a center-only draft lot can never get a location (prod).
- [INV-02-G2](inv-02-lots.md): an abandoned draft lot cannot be voided (Q).
- [INV-03-G2](inv-03-lot-conditions.md): a reading time without offset is stored as UTC.
- [INV-05-G3](inv-05-labels.md): which label types the warehouse prints (Q).
- [INV-06-G1](inv-06-transfer-dispatch.md): two contracts for dispatch and receipt (Q).
- [INV-06-G3](inv-06-transfer-dispatch.md): a prepared transfer cannot be cancelled.
- [INV-06](inv-06-transfer-dispatch.md) (doc drift): the transfers README says signatures are uploaded images; W12 uses a SignaturePad.
- [INV-08-G3](inv-08-discrepancies.md): `ack_missing` creates no write-off (Q).
- [INV-09-G1](inv-09-courier-assignment.md): a revise reusing a line id returns 500.
- [INV-10-G2](inv-10-reconciliation.md): stale intents accumulate unexecuted.
- [INV-11-G2](inv-11-write-offs.md): the supervisor has no write-off permission (Q).

### Laboratory
- [LAB-10-G3](lab-10-larval-studies.md): the entomologist cannot void their own larval survey, only the admin; #457 (owner decides who voids).
- [LAB-10-G4](lab-10-larval-studies.md): ICP, IRP and Breteau are never numbers until the organization adopts a verified formula; no bands in the demo; #457.
- [LAB-10-G5](lab-10-larval-studies.md): the design shows an EA-2 verification tab, the backend has EA-1 only (Q, then #457).
- [LAB-10-G6](lab-10-larval-studies.md): larval surveys feed no dashboard; #457.
- [LAB-03-G1](lab-03-photo-annotation.md): only the admin exports the training dataset (Q).
- [LAB-03-G2, LAB-04-G5](lab-04-recounts.md): the admin is the only possible third counter, and an export disqualifies them (Q).
- [LAB-04-G3](lab-04-recounts.md): the adjudicated value does not reach counts or W53 (Q).
- [LAB-05-G3](lab-05-paddle-reuse.md): paddle reuse needs `inventory.reconcile` (Q).
- [LAB-07-G4](lab-07-lab-write-offs.md): W39 offers bags only (Q).
- [LAB-07-G5](lab-07-lab-write-offs.md): an uncounted bag can never be disposed (Q).
- [LAB-08-G2](lab-08-wolbachia-results.md): a PCR batch closes without a report (Q).
- [LAB-08-G3](lab-08-wolbachia-results.md): `/pcr` routes have no W code.
- [LAB-11-G2](lab-11-lab-configuration.md): the same admin creates and verifies a method (Q).

### Releases and fleet
- [REL-02-G2](rel-02-permits.md): the W44 map shows only the current page.
- [REL-03-G2](rel-03-suspend-permit.md): every courier gets every suspension (Q).
- [REL-03-G3](rel-03-suspend-permit.md): pending release tasks are not cancelled on suspension (Q, then #431).
- [REL-04-G3](rel-04-plan-release.md): a past day returns the blocked-permit code.
- [REL-04-G4](rel-04-plan-release.md): W45 lists no planned releases.
- [REL-05-G2](rel-05-release-devices.md): W47 has no status filter or counts.
- [REL-05-G3](rel-05-release-devices.md): devices can be registered from a blocked lot (Q).
- [REL-06-G2](rel-06-release-records.md): blocked or rejected releases never appear in W46 (Q).
- [FLT-01-G1](flt-01-motorcycles.md): W20 lacks km, next service and efficiency.
- [FLT-01-G2](flt-01-motorcycles.md): no form to edit plate or center.
- [FLT-01-G4, FLT-02-G1](flt-02-responsibility-letters.md): responsibility letters have no create form, only the API (Q: are letters mandatory?).
- [FLT-02-G2](flt-02-responsibility-letters.md): the signed letter cannot be stored or opened; `document_reference` is a loose UUID (Q).
- [FLT-02-G3](flt-02-responsibility-letters.md): no validation on letter create (any member as courier, future dates, duplicates, unknown fields ignored); fold into the G1 issue if one is opened.
- [FLT-02-G4](flt-02-responsibility-letters.md): no backend test covers letter create, list scope or void; #431 (verification item).
- [FLT-03-G2](flt-03-services-safety-hold.md): a pending severe hold is invisible in W21 and on the phone (prod).
- [FLT-03-G3](flt-03-services-safety-hold.md): clearing a fault needs no inspection (Q).

### People and administration
- [PEO-01-G1](peo-01-users.md): W48 lacks center, expired trainings and app version.
- [PEO-02-G3](peo-02-person-record.md): supervisors cannot open W49 (Q).
- [PEO-03-G1](peo-03-trainings.md): W50 cannot revoke a certificate (prod).
- [PEO-03-G3](peo-03-trainings.md): the server enforces training only for `release.record` (Q).
- [PEO-04-G1](peo-04-evaluations.md): W51 says evaluations cannot be corrected, but the API corrects (prod).
- [PEO-04-G2](peo-04-evaluations.md): rubrics and notice policies only through the API (prod).
- [PEO-04-G3](peo-04-evaluations.md): supervisor and coordinator cannot open W51 (Q).
- [PEO-04-G5](peo-04-evaluations.md): a stale correction answers 429 instead of 409.
- [PEO-05-G1](peo-05-roles-matrix.md): no scope per cell or read-only external profiles.
- [PEO-05-G3](peo-05-roles-matrix.md): no catalog of grantable codes.
- [ADM-01-G2](adm-01-rule-parameters.md): the entomologist cannot read band history (Q).
- [ADM-01-G3](adm-01-rule-parameters.md): bands cannot be voided.
- [ADM-02-G1](adm-02-catalogs.md): `usage_count` ignores events in review.
- [ADM-04-G2](adm-04-organization-centers.md): closing a center ignores people whose only center it is (prod; Q).
- [ADM-04-G3](adm-04-organization-centers.md): center close reason minimum is 5, not 10.
- [ADM-04-G4](adm-04-organization-centers.md): center history is not shown.
- [ADM-04-G5](adm-04-organization-centers.md): a no-op save bumps the revision.
- [ADM-04-G6, DSH-04-G3](dsh-04-comparison.md): inactive centers appear in W56.
- [ADM-05-G3](adm-05-phones.md): every login creates a device row; no archive.

### Dashboards, portal, regulatory and community
- [DSH-01-G3, DSH-04-G5](dsh-04-comparison.md): W56 laboratory figures do not link and use the legacy endpoint; #457.
- [DSH-02-G2](dsh-02-prevalence.md): no per-quadrant line in W54.
- [DSH-02-G3](dsh-02-prevalence.md): voided samples show no reason or author.
- [DSH-03-G1, DSH-04-G4](dsh-03-operations-dashboard.md): supply and sync figures have no source.
- [DSH-03-G2](dsh-03-operations-dashboard.md): shift, task and fuel rows do not link; #431.
- [DSH-03-G3](dsh-03-operations-dashboard.md): closed incidents counted by report date, not closing date; #431.
- [DSH-03-G4](dsh-03-operations-dashboard.md): W55/W56 responses carry no `epi_week`; #431.
- [DSH-04-G2](dsh-04-comparison.md): W56 offers prevalence that the API refuses.
- [POR-01-G2](por-01-portal.md): one cut-off date for the whole home.
- [POR-02-G4](por-02-portal-downloads.md): the design promises a log of every query and download, public reads are anonymous and not logged (Q; #457 with POR-02-G1 if wanted).
- [POR-01-G3](por-01-portal.md): portal JSON hand-parsed; #376.
- [REG-01-G2](reg-01-official-exports.md): W57 has no "include voided" option.
- [REG-01-G4](reg-01-official-exports.md): an exporter with `recount.create` gets an empty lab file silently (same root as LAB-02-G1).
- [REG-02-G6](reg-02-arco.md): create and PATCH answers return `owner_name: null`.
- [REG-03-G3](reg-03-data-transfers.md): one purpose and one field fixed by a DB constraint; #120 only if the owner names other purposes.
- [REG-04-G3](reg-04-access-log.md): W60 filter lacks `user.temporary_password`; #376.
- [REG-06-G1](reg-06-portal-settings.md): `PUT /portal-settings/update/` without `enabled` returns 500; #431.
- [REG-06-G4](reg-06-portal-settings.md): OpenAPI types portal settings as an array.
- [COM-01-G2](com-01-community.md): W52 requires agreements, the API does not.

## 6. Fixed since the 2026-12-01 audit

| Audit finding | Now | Evidence |
|---|---|---|
| `GET /release-points/` 500 (regression of PR #456) breaks W45 planning and the W23 editor | fixed on `develop` (10b204f7, merge 11d7943b); pending the milestone merge to master | `backend/tests/test_release_points_api_list.py`; [REL-04](rel-04-plan-release.md), [GEO-03](geo-03-map-editor.md) |
| Official exports leaked voided readings, voided counts, unpublished blind-QA counts and RFC across purposes | fixed, all four | `backend/privacy/exports.py:125,166-169,234-250`; `test_official_exports_121.py`; [REG-01](reg-01-official-exports.md) |
| Portal: no small-cell suppression; voided readings counted | fixed (#439) | `backend/privacy/suppression.py`; `portal.py:174`; [POR-01](por-01-portal.md) |
| API keys authenticated nothing | fixed (#440) | `backend/privacy/institution_authentication.py:83`; [ADM-03](adm-03-api-keys.md) |
| Quadrant closure: not-recovered removal unresolvable from the web, blockers without links, no remove tasks | fixed (#443) | `test_every_visible_blocker_has_a_typed_target`; [SUP-09](sup-09-quadrant-closure.md) |
| Shift, relocation, permit and device notices had no codes on the phone | fixed (#444) | `test_shift_observation_444.py`; `mobile/test/notices-444.test.ts`; [ACC-09](acc-09-notifications.md) |
| Ctrl+K opened only incident, motorcycle and quadrant records | fixed (#449): 17 record types | [ACC-08](acc-08-search-record.md) |
| W47 had no web registration of release devices | fixed (#442): bulk registration | [REL-05](rel-05-release-devices.md) |
| A courier of center A could open a shift or load fuel with a center B motorcycle | fixed in code (not visible on demo because couriers have all-center grants) | `test_shift_scope_201` 9/9, `test_fuel_scope_438` 8/8; `backend/fleet/fuel_services.py:29-36`; [FLD-12](fld-12-fuel-load.md), [FLD-20](fld-20-motorcycle-change.md) |
| Certificate expiry and third adverse evaluation had no producer | partly fixed: the producers exist, delivery does not (see SUP-07-G1 row in section 1) | `backend/people/notices.py:220-258`; [PEO-03](peo-03-trainings.md), [PEO-04](peo-04-evaluations.md) |

Still open from the audit and listed above: non-critical email never sent (ACC-09-G2), W21 fuel receipt photo (FLD-12-G1), W55 supply/sync sources and record links (DSH-03-G1, G2), W56 laboratory links (DSH-04-G5), interventions void (SUP-06-G1), lab configuration screens (LAB-11-G1).
