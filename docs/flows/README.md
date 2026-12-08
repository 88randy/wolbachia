# Flows map

One file per end-to-end flow. Each file is meant to double as a test script for the integral test (#431), and each states with evidence what works.

- Base: master 4c6456d0 (after PRs #447, #455 and #456).
- Built from the 2026-12-01 flow audit (100 flows). It was updated against the code, and flows the audit did not list were added.
- Supporting files:
  - [SUMMARY.md](SUMMARY.md): one page with state per role, top gaps, decisions and questions.
  - [gaps.md](gaps.md): prioritized gaps.
  - [integral-test-script.md](integral-test-script.md): the #431 script.
  - [inventory.md](inventory.md): layer inventory of backend, web, mobile and roles.
  - [drafts/](drafts/): unpublished checklists and issue drafts.

## Status legend
| Status | Meaning |
|---|---|
| COMPLETO-AUTO | an existing automated test passes; the flow file cites the file and the command |
| COMPLETO-RECORRIDO | walked on the isolated stack (`wbflows`): API replay and/or browser, with steps and result |
| PARCIAL | works in part; the file says what fails, with file:line |
| ROTO | exists but fails |
| FALTANTE | missing in at least one app the flow needs |
| NO VERIFICADO | only read in code, or needs the physical phone (goes to #431) |

A flow takes the status of its weakest P1 step. Screen-only phone steps are NOT VERIFIED and do not lower the status of the server and web path; the flow file marks them separately.

## Priority
- **P1:** critical for the integral test or production.
- **P2:** important.
- **P3:** the rest.

## Flow index

Column "12-01" is the status in the 2026-12-01 audit where it named the flow (C = complete, P = partial, F = missing, — = not singled out). Column "Now" is filled as each flow file is written.

### Access and session
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| ACC-01 | Web sign-in, organization choice, forced password change (W1) | all office | web | P1 | — | COMPLETO-RECORRIDO | [acc-01-web-sign-in.md](acc-01-web-sign-in.md) |
| ACC-02 | Password reset by email (W1) | all office | web | P2 | — | COMPLETO-RECORRIDO | [acc-02-password-reset.md](acc-02-password-reset.md) |
| ACC-03 | Phone sign-in and unlock (P1, P2) | courier | mobile | P1 | — | COMPLETO-RECORRIDO | [acc-03-phone-sign-in.md](acc-03-phone-sign-in.md) |
| ACC-04 | Phone sign-out | courier | mobile | P1 | F | in progress (branch develop-mobile-logout, other session) | [acc-04-phone-sign-out.md](acc-04-phone-sign-out.md) |
| ACC-05 | Lost phone: remote sign-out from W49, final upload | admin, courier | web, mobile | P1 | — | COMPLETO-RECORRIDO | [acc-05-lost-phone.md](acc-05-lost-phone.md) |
| ACC-06 | Privacy notice acknowledgment | all | web, mobile | P3 | — | FALTANTE | [acc-06-privacy-notice.md](acc-06-privacy-notice.md) |
| ACC-07 | Home per profile, "needs your attention" (W2) | all office | web | P2 | — | PARCIAL | [acc-07-home.md](acc-07-home.md) |
| ACC-08 | Universal search, Ctrl+K and scan (W3), universal record (W4) | office | web | P2 | P | COMPLETO-RECORRIDO | [acc-08-search-record.md](acc-08-search-record.md) |
| ACC-09 | Notifications: panel and preferences (W5), phone inbox (P28) | all | web, mobile | P2 | P | PARCIAL | [acc-09-notifications.md](acc-09-notifications.md) |

### Field operation (courier)
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| FLD-01 | Open shift with motorcycle checks (P3–P7), seen live in W28 | courier, supervisor | mobile, web | P1 | P | COMPLETO-RECORRIDO | [fld-01-open-shift.md](fld-01-open-shift.md) |
| FLD-02 | Receive supplies on the phone (P8) from a W15 assignment | courier, supervisor | mobile, web | P1 | P | COMPLETO-RECORRIDO | [fld-02-supply-receipt.md](fld-02-supply-receipt.md) |
| FLD-03 | Day plan and map (P9, P10) from the W26 schedule | courier | mobile | P1 | — | COMPLETO-RECORRIDO | [fld-03-day-plan.md](fld-03-day-plan.md) |
| FLD-04 | Place an ovitrap (P13) | courier | mobile, web | P1 | — | COMPLETO-RECORRIDO | [fld-04-place-ovitrap.md](fld-04-place-ovitrap.md) |
| FLD-05 | Check an ovitrap (P14), seen in W30 / W4 | courier, supervisor | mobile, web | P1 | — | COMPLETO-RECORRIDO | [ovitrap-check.md](ovitrap-check.md) |
| FLD-06 | Replace an ovitrap (P15) | courier | mobile, web | P2 | — | COMPLETO-RECORRIDO | [fld-06-replace-ovitrap.md](fld-06-replace-ovitrap.md) |
| FLD-07 | Relocate an ovitrap (P16), approve or reject in W31 | courier, supervisor | mobile, web | P1 | — | COMPLETO-RECORRIDO | [fld-07-relocate-ovitrap.md](fld-07-relocate-ovitrap.md) |
| FLD-08 | Remove an ovitrap (P17) | courier | mobile, web | P2 | P | COMPLETO-RECORRIDO | [fld-08-remove-ovitrap.md](fld-08-remove-ovitrap.md) |
| FLD-09 | Supply detail (P12) and invalid code (P21) | courier | mobile | P3 | — | COMPLETO-RECORRIDO (server) + COMPLETO-AUTO (phone) | [fld-09-supply-detail-invalid-code.md](fld-09-supply-detail-invalid-code.md) |
| FLD-10 | Record a release (P18, P19), seen in W46 | courier, coordinator | mobile, web | P1 | P | COMPLETO-RECORRIDO | [fld-10-record-release.md](fld-10-record-release.md) |
| FLD-11 | Collect a Wolbachia sample (P20), seen in W40 / W54 | courier, entomologist | mobile, web | P2 | — | COMPLETO-RECORRIDO | [fld-11-sample-collect.md](fld-11-sample-collect.md) |
| FLD-12 | Fuel load (P22), seen in W21 | courier, supervisor | mobile, web | P2 | P | PARCIAL | [fld-12-fuel-load.md](fld-12-fuel-load.md) |
| FLD-13 | Report an incident from the phone (P23), handled in W6 / W7 | courier, supervisor | mobile, web | P1 | — | COMPLETO-RECORRIDO | [fld-13-phone-incident.md](fld-13-phone-incident.md) |
| FLD-14 | Emergency or accident (P24), critical incident | courier, supervisor | mobile, web | P1 | — | PARCIAL | [fld-14-emergency.md](fld-14-emergency.md) |
| FLD-15 | Community activity on the phone (P25), seen in W52 | courier, promoter | mobile, web | P2 | — | COMPLETO-RECORRIDO | [fld-15-community-activity.md](fld-15-community-activity.md) |
| FLD-16 | Close shift and reconcile supplies (P26, P27), seen in W16 | courier, supervisor | mobile, web | P1 | P | COMPLETO-RECORRIDO | [fld-16-close-shift.md](fld-16-close-shift.md) |
| FLD-17 | Validate a shift in W29; observation and reply on the phone | supervisor, courier | web, mobile | P1 | P | COMPLETO-RECORRIDO | [fld-17-validate-shift.md](fld-17-validate-shift.md) |
| FLD-18 | Void or correct own record (P29 history) | courier | mobile, web | P1 | — | PARCIAL | [fld-18-void-correct.md](fld-18-void-correct.md) |
| FLD-19 | Trainings and evaluation on the phone (P30) | courier, supervisor | mobile, web | P3 | — | PARCIAL | [fld-19-phone-training.md](fld-19-phone-training.md) |
| FLD-20 | Motorcycle change mid-shift | courier, supervisor | mobile, web | P2 | — | COMPLETO-RECORRIDO | [fld-20-motorcycle-change.md](fld-20-motorcycle-change.md) |
| FLD-21 | GPS track and speed lock (P32), seen in W28 / W29 | courier, supervisor | mobile, web | P2 | — | COMPLETO-RECORRIDO | [fld-21-track-speed-lock.md](fld-21-track-speed-lock.md) |
| FLD-22 | Calendar (P33, P33b) | courier | mobile | P3 | — | COMPLETO-RECORRIDO (data) + COMPLETO-AUTO (phone) | [fld-22-calendar.md](fld-22-calendar.md) |
| FLD-23 | Offline sync: retries, clock skew, idempotency, revoked access | courier | mobile, backend | P1 | — | COMPLETO-RECORRIDO | [fld-23-offline-sync.md](fld-23-offline-sync.md) |
| FLD-24 | App update: published version, minimum version, signed APK (W67) | admin, courier | web, mobile | P1 | F | FALTANTE | [fld-24-app-update.md](fld-24-app-update.md) |
| FLD-25 | Phone settings and diagnostics (P31) | courier | mobile | P3 | — | COMPLETO-AUTO | [fld-25-phone-settings.md](fld-25-phone-settings.md) |

### Supervision and scheduling
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| SUP-01 | Review queue W30: accept, void, open incident | supervisor | web | P1 | — | PARCIAL | [sup-01-review-queue.md](sup-01-review-queue.md) |
| SUP-02 | Live shifts map (W28) | supervisor, coordinator | web | P2 | — | COMPLETO-RECORRIDO | [sup-02-live-shifts.md](sup-02-live-shifts.md) |
| SUP-03 | Quadrant assignment to couriers (W25) | supervisor, coordinator | web, mobile | P1 | — | COMPLETO-RECORRIDO | [sup-03-quadrant-assignment.md](sup-03-quadrant-assignment.md) |
| SUP-04 | Weekly schedule and reassignment (W26) | supervisor | web, mobile | P1 | — | COMPLETO-RECORRIDO | [sup-04-weekly-schedule.md](sup-04-weekly-schedule.md) |
| SUP-05 | Risk categories weekly import (W27) | entomologist | web | P2 | — | COMPLETO-RECORRIDO | [sup-05-risk-import.md](sup-05-risk-import.md) |
| SUP-06 | Third-party interventions (W32) | supervisor, entomologist | web | P3 | P | PARCIAL | [sup-06-interventions.md](sup-06-interventions.md) |
| SUP-07 | Incident tray and detail: escalate, reassign, close with evidence (W6, W7) | supervisor, coordinator | web | P1 | — | PARCIAL | [sup-07-incidents.md](sup-07-incidents.md) |
| SUP-08 | Incident types configuration (W64) | admin | web | P2 | — | COMPLETO-RECORRIDO | [sup-08-incident-types.md](sup-08-incident-types.md) |
| SUP-09 | Quadrant closure wizard (W33), removal tasks | supervisor, coordinator | web, mobile | P2 | P | PARCIAL | [sup-09-quadrant-closure.md](sup-09-quadrant-closure.md) |

### Quadrants and sampling
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| GEO-01 | Quadrant map with layers (W22) | supervisor, entomologist | web | P2 | — | COMPLETO-RECORRIDO | [geo-01-quadrant-map.md](geo-01-quadrant-map.md) |
| GEO-02 | New quadrant version, blocks and points (W23, W24) | coordinator, entomologist | web | P2 | — | PARCIAL | [geo-02-quadrant-version.md](geo-02-quadrant-version.md) |
| GEO-03 | Map editor: points and release points | coordinator | web | P2 | — | ROTO on master; fixed on develop (10b204f7) | [geo-03-map-editor.md](geo-03-map-editor.md) |
| GEO-04 | Offline map tiles on the phone (map manifests) | courier, admin | mobile, backend | P2 | — | PARCIAL | [geo-04-offline-tiles.md](geo-04-offline-tiles.md) |

### Inventory
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| INV-01 | Supply catalog (W8) | admin, warehouse | web | P2 | — | COMPLETO-RECORRIDO | [inv-01-supply-catalog.md](inv-01-supply-catalog.md) |
| INV-02 | Lots and new biological lot (W9, W10) | warehouse | web | P1 | — | PARCIAL | [inv-02-lots.md](inv-02-lots.md) |
| INV-03 | Lot conditions and blocking (W18) | warehouse, entomologist | web | P2 | — | ROTO | [inv-03-lot-conditions.md](inv-03-lot-conditions.md) |
| INV-04 | Locations (W11) | admin, warehouse | web | P3 | — | COMPLETO-RECORRIDO | [inv-04-locations.md](inv-04-locations.md) |
| INV-05 | QR labels print (W19) | warehouse | web | P1 | — | PARCIAL | [inv-05-labels.md](inv-05-labels.md) |
| INV-06 | Transfer and dispatch (W12) | warehouse | web | P1 | — | PARCIAL | [inv-06-transfer-dispatch.md](inv-06-transfer-dispatch.md) |
| INV-07 | Reception at center (W13) | supervisor | web | P1 | — | PARCIAL | [inv-07-reception.md](inv-07-reception.md) |
| INV-08 | Discrepancies (W14) | warehouse, supervisor | web | P1 | — | PARCIAL | [inv-08-discrepancies.md](inv-08-discrepancies.md) |
| INV-09 | Assignment to couriers (W15), delivery to the phone | supervisor | web, mobile | P1 | P | COMPLETO-RECORRIDO | [inv-09-courier-assignment.md](inv-09-courier-assignment.md) |
| INV-10 | Daily reconciliation and accepting returns (W16) | supervisor | web, mobile | P1 | P | COMPLETO-RECORRIDO | [inv-10-reconciliation.md](inv-10-reconciliation.md) |
| INV-11 | Shrinkage and write-offs (W17) | warehouse, supervisor | web | P2 | — | ROTO | [inv-11-write-offs.md](inv-11-write-offs.md) |

### Laboratory
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| LAB-01 | Bag reception (W34) | entomologist | web | P1 | P | PARCIAL | [lab-01-bag-reception.md](lab-01-bag-reception.md) |
| LAB-02 | Egg count and validation (W35) | entomologist | web | P1 | — | PARCIAL | [lab-02-egg-count.md](lab-02-egg-count.md) |
| LAB-03 | Count in photo, annotation and dataset export (W35, W72) | entomologist | web | P2 | — | COMPLETO-RECORRIDO | [lab-03-photo-annotation.md](lab-03-photo-annotation.md) |
| LAB-04 | Recounts and adjudication (W36) | entomologist | web | P2 | P | FALTANTE | [lab-04-recounts.md](lab-04-recounts.md) |
| LAB-05 | Recycled egg paddles (W37) | entomologist | web | P2 | P | FALTANTE | [lab-05-paddle-reuse.md](lab-05-paddle-reuse.md) |
| LAB-06 | UIEB shipment (W38) | entomologist, regulatory | web | P2 | P | FALTANTE | [lab-06-uieb-shipment.md](lab-06-uieb-shipment.md) |
| LAB-07 | Lab biological write-offs (W39) | entomologist | web | P2 | — | ROTO | [lab-07-lab-write-offs.md](lab-07-lab-write-offs.md) |
| LAB-08 | Wolbachia results and PCR batches (W40) | entomologist | web | P2 | — | COMPLETO-RECORRIDO (API; UI NO VERIFICADO) | [lab-08-wolbachia-results.md](lab-08-wolbachia-results.md) |
| LAB-09 | Third-party material requests (W41) | entomologist, regulatory | web | P3 | P | FALTANTE | [lab-09-material-requests.md](lab-09-material-requests.md) |
| LAB-10 | Larval studies EA-1 (W42) | entomologist | web | P3 | F | FALTANTE (web; backend COMPLETO-RECORRIDO) | [lab-10-larval-studies.md](lab-10-larval-studies.md) |
| LAB-11 | Lab methods, QA and reception policy configuration | admin, entomologist | web | P2 | F | FALTANTE | [lab-11-lab-configuration.md](lab-11-lab-configuration.md) |

### Releases and permits
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| REL-01 | Permit types (W43) | regulatory, admin | web | P2 | — | PARCIAL | [rel-02-permits.md](rel-02-permits.md) |
| REL-02 | Permits, table and map (W44) | regulatory | web | P1 | — | PARCIAL | [rel-02-permits.md](rel-02-permits.md) |
| REL-03 | Suspend a permit now (W45), effect on the phone | regulatory, courier | web, mobile | P1 | — | COMPLETO-RECORRIDO | [rel-03-suspend-permit.md](rel-03-suspend-permit.md) |
| REL-04 | Plan a release (permit schedule) | coordinator | web, mobile | P1 | F | ROTO on master; fixed on develop (10b204f7) | [rel-04-plan-release.md](rel-04-plan-release.md) |
| REL-05 | Release devices (W47) | warehouse, coordinator | web | P2 | F | PARCIAL | [rel-05-release-devices.md](rel-05-release-devices.md) |
| REL-06 | Release records (W46) | coordinator, regulatory | web | P1 | — | PARCIAL | [rel-06-release-records.md](rel-06-release-records.md) |

### Fleet
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| FLT-01 | Motorcycles list and record (W20, W21) | supervisor, admin | web | P2 | — | PARCIAL | [flt-01-motorcycles.md](flt-01-motorcycles.md) |
| FLT-02 | Responsibility letters | supervisor, admin | web | P3 | F | FALTANTE | [flt-02-responsibility-letters.md](flt-02-responsibility-letters.md) |
| FLT-03 | Services, inspection clearance, safety hold | supervisor, admin | web, mobile | P2 | — | PARCIAL | [flt-03-services-safety-hold.md](flt-03-services-safety-hold.md) |

### People
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| PEO-01 | Users and memberships (W48) | admin | web | P1 | P | COMPLETO-RECORRIDO | [peo-01-users.md](peo-01-users.md) |
| PEO-02 | Person record, reveal RFC (W49) | admin, supervisor | web | P1 | — | PARCIAL | [peo-02-person-record.md](peo-02-person-record.md) |
| PEO-03 | Trainings and certifications (W50) | admin | web, mobile | P2 | P | PARCIAL | [peo-03-trainings.md](peo-03-trainings.md) |
| PEO-04 | Evaluations and rubrics (W51) | supervisor, coordinator | web, mobile | P2 | P | PARCIAL | [peo-04-evaluations.md](peo-04-evaluations.md) |
| PEO-05 | Roles and permissions matrix (W65) | admin | web | P1 | — | COMPLETO-RECORRIDO | [peo-05-roles-matrix.md](peo-05-roles-matrix.md) |

### Community
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| COM-01 | Community notices, talks and complaints linked to incidents (W52) | promoter | web | P2 | P | PARCIAL | [com-01-community.md](com-01-community.md) |

### Dashboards
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| DSH-01 | Entomology dashboard and drill-down (W53) | entomologist, coordinator | web | P2 | — | PARCIAL | [dsh-01-entomology-dashboard.md](dsh-01-entomology-dashboard.md) |
| DSH-02 | Wolbachia prevalence (W54) | entomologist, coordinator | web | P2 | — | PARCIAL | [dsh-02-prevalence.md](dsh-02-prevalence.md) |
| DSH-03 | Operations dashboard (W55) | supervisor, coordinator | web | P2 | P | PARCIAL | [dsh-03-operations-dashboard.md](dsh-03-operations-dashboard.md) |
| DSH-04 | Comparison across centers or quadrants (W56) | coordinator | web | P3 | P | PARCIAL | [dsh-04-comparison.md](dsh-04-comparison.md) |

### Regulatory and privacy
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| REG-01 | Official exports (W57) | regulatory, entomologist | web | P1 | P | PARCIAL | [reg-01-official-exports.md](reg-01-official-exports.md) |
| REG-02 | ARCO requests (W58) | regulatory | web | P2 | — | PARCIAL | [reg-02-arco.md](reg-02-arco.md) |
| REG-03 | Data-transfer authorizations (W59) | regulatory | web | P2 | — | PARCIAL | [reg-03-data-transfers.md](reg-03-data-transfers.md) |
| REG-04 | Access log (W60) | regulatory, admin | web | P2 | — | PARCIAL | [reg-04-access-log.md](reg-04-access-log.md) |
| REG-05 | Retention (W61) | regulatory, admin | web | P3 | — | PARCIAL | [reg-05-retention.md](reg-05-retention.md) |
| REG-06 | Public portal settings | regulatory | web | P2 | — | PARCIAL | [reg-06-portal-settings.md](reg-06-portal-settings.md) |

### Administration and platform
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| ADM-01 | Versioned rule parameters and entomology bands (W62), reaching the phone | admin | web, mobile | P1 | — | COMPLETO-RECORRIDO | [adm-01-rule-parameters.md](adm-01-rule-parameters.md) |
| ADM-02 | Catalogs (W63), reaching the phone | admin | web, mobile | P1 | — | COMPLETO-RECORRIDO | [adm-02-catalogs.md](adm-02-catalogs.md) |
| ADM-03 | API keys and institution API (W66) | admin | web, backend | P2 | P | COMPLETO-RECORRIDO (API; W66 no Vitest) | [adm-03-api-keys.md](adm-03-api-keys.md) |
| ADM-04 | Organization settings and centers (W68) | admin | web | P2 | — | COMPLETO-RECORRIDO (API and W68; center UI NO VERIFICADO) | [adm-04-organization-centers.md](adm-04-organization-centers.md) |
| ADM-05 | Phones list (W67) | admin | web | P2 | P | COMPLETO-RECORRIDO | [adm-05-phones.md](adm-05-phones.md) |
| ADM-06 | Platform admin: new organization | platform admin | web | P1 | — | COMPLETO-RECORRIDO | [adm-06-new-organization.md](adm-06-new-organization.md) |
| ADM-07 | Notification producers: scheduled jobs and email | system | backend | P2 | P | PARCIAL | [adm-07-notification-producers.md](adm-07-notification-producers.md) |

### Public portal
| ID | Flow | Roles | Apps | Pri | 12-01 | Now | File |
|---|---|---|---|---|---|---|---|
| POR-01 | Portal home, map and trends (W69, W70) | government, public | web | P2 | P | PARCIAL | [por-01-portal.md](por-01-portal.md) |
| POR-02 | Portal downloads (W71) | government, public | web | P3 | F | FALTANTE | [por-02-portal-downloads.md](por-02-portal-downloads.md) |

## How a flow file is built
See [ovitrap-check.md](ovitrap-check.md) for the reference layout:
1. Header: roles, goal, priority, status.
2. Mermaid diagram.
3. Step table: screen → action → endpoint → effect → next, with status and evidence per step.
4. Replay evidence on `wbflows`.
5. Lists: filters, search, ordering and server-side paging. Loading, empty and error states. Validations.
6. Mid-flow failures: no network, expired session, revoked permission.
7. The tests that prove it, with commands and results.
8. Gaps found, with file:line.
