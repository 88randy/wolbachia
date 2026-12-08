# Flows map: summary

Status as of 2026-12-07. Base: master 4c6456d0, walked on the isolated stack `wbflows` (demo seed plus own test users). Index: [README.md](README.md). Gaps: [gaps.md](gaps.md). Test script: [integral-test-script.md](integral-test-script.md). Drafts: [drafts/](drafts/README.md).

## Status of the 103 flows
| Status | Flows |
|---|---|
| COMPLETO-RECORRIDO (replayed on the API and/or walked in the browser, plus tests) | 45 |
| COMPLETO-AUTO (automated tests only) | 1 |
| PARCIAL (works with gaps) | 41 |
| ROTO (a step fails) | 5 |
| FALTANTE (a screen or the flow does not exist) | 10 |
| In progress (phone sign-out, branch `develop-mobile-logout`) | 1 |

Phone screens themselves (camera, GPS, TalkBack, offline, PIN) were not walked on a device: they are the NOT VERIFIED items in the script.

## By role
| Role | Complete | Partial | Broken | Missing | Reading |
|---|---|---|---|---|---|
| Courier (phone) | 23 | 5 | 0 | 1 | The field day works end to end on the server; training read (P30) is blocked by permissions; sign-out in progress. |
| Supervisor | 15 | 14 | 1 | 1 | Review queue, shifts, schedule and incidents work; notices are never delivered; closing a quadrant can be silently undone. |
| Coordinator | 3 | 10 | 2 | 0 | Default profile lacks schedule, shift, motorcycle, sample and closure codes: most dashboards show "—" or 403. |
| Warehouse | 2 | 5 | 2 | 0 | Lots and transfers work; breached lots and RPBI write-offs fail; cannot close discrepancies. |
| Entomologist / lab | 5 | 7 | 2 | 6 | Reception and counting work; recount, paddle reuse, UIEB shipment, material requests, larval studies and lab configuration screens are missing. |
| Regulatory | 1 | 9 | 0 | 2 | Exports no longer leak, but never carry the RFC; ARCO uses calendar days; access log covers users only; no privacy notice UI. |
| Admin | 11 | 8 | 0 | 3 | Users, catalogs, parameters, API keys, centers and phones work; no APK/version management (#146). |
| Promoter | 1 | 1 | 0 | 0 | Activities work; complaints cannot link to an incident. |
| Government / public | 0 | 2 | 0 | 2 | Portal suppresses correctly, but k = 10 hides every demo figure; no downloads (W71). |

(A flow with several roles counts once per role.)

## Top 10 gaps
1. **FLD-14** an accident saved before the shift opens never becomes an incident (safety). Production blocker.
2. **FLT-03** W30 cannot discard a severe motorcycle safety hold (409 `safety_disposition_required`).
3. **INV-03** a lot with a temperature breach can never be released (needed incident type cannot be created).
4. **INV-11 / LAB-07** W17 and W39 never bind the RPBI receipt: every biological write-off fails with 409.
5. **INV-07** one unknown label at reception creates a discrepancy that never closes and blocks later receipts.
6. **SUP-07 / ACC-09 / PEO-03 / PEO-04 / ADM-07** incident and training notices stop at intent rows; nobody receives them.
7. **Role matrix** (20 gap IDs): default profiles do not match `docs/web-screens.md`; six lab codes are in no profile and cannot be granted.
8. **REG-01 / REG-03 / PEO-02** the RFC can neither be entered, encrypted (no KMS) nor exported (W57 sends no `purpose`) → #120, #18.
9. **FLD-13 / FLT-02** couriers can read every incident of their center and every responsibility letter of their motorcycle (privacy).
10. **Lab screens** W36 recount, W37, W38, W41 and lab configuration missing → new-issue draft.

Fixed since the 12-01 audit (confirmed): export leaks, portal small-cell suppression and voided readings, center scope for motorcycles and fuel, API keys authenticate (#440), W33 (#443), notice codes (#444), Ctrl+K. The release-points 500 is fixed on `develop` (10b204f7), pending the milestone merge to master.

## Drafts (not published)
Checklists for open issues #431, #120, #146, #454, #18, #376 and #457, and three new-issue drafts (lab screens; courier reads own trainings; offline map manifest, conditional). Net open issues if all are accepted: +2 (+3 with the conditional one). See [drafts/README.md](drafts/README.md).

## Decisions taken without the owner
1. **qa-my-app replaced by the built-in browser and API replay.** Its init writes outside `docs/flows/`.
2. **Demo user passwords rotated in the isolated DB** to random values kept outside git; the worktree's demo credentials file was never opened.
3. **Mobile tests run with `node --test`** (what `mobile/package.json` runs), not Jest.
4. **Most web screens verified by API replay plus their Vitest**, not a full browser walk; screens without Vitest are marked NOT VERIFIED.
5. **Release-points 500 marked "fixed on develop"**, not an open gap (verified at 10b204f7).
6. **The `review-followup` incident type was created only on `wbflows`** to walk SUP-01; the seed lacks it (prerequisite in gaps.md §3).
7. **Gaps routed to existing open issues first**; new issues only for scope no open issue covers; defects found go to #431.
8. **Defaults not applied by the code were reported, not assumed**: W55 counts closed incidents by report date; W55/W56 API has no epi week.

## Questions for the owner
Each flow file lists its own; these change expected results most:
1. **Role matrix:** who plans releases and registers permits; what the coordinator, warehouse and regulatory may see and do; who holds material requests and UIEB shipments ([PEO-05](peo-05-roles-matrix.md)).
2. **Blind QA:** should a second entomologist's counts be hidden from totals on W35/W53, or only during QA? ([LAB-02](lab-02-egg-count.md))
3. **Portal:** minimum k, totals period, who publishes, and what W71 downloads offer ([POR-01](por-01-portal.md), [POR-02](por-02-portal-downloads.md)).
4. **ARCO:** business days and which calendar; who owns requests and gets reminders ([REG-02](reg-02-arco.md)).
5. **Unknown label at reception:** reject, quarantine or add to the transfer? ([INV-07](inv-07-reception.md))
6. **Quadrant closure:** must a new version be refused after closing? ([SUP-09](sup-09-quadrant-closure.md))
7. **Privacy notice:** must it block work until accepted, and who publishes it? ([ACC-06](acc-06-privacy-notice.md))
8. **Couriers' own records:** scores or pass/fail only on P30? ([FLD-19](fld-19-phone-training.md))
9. **Offline map:** must departure require a downloaded map? (decides the conditional draft; [GEO-04](geo-04-offline-tiles.md))
10. **Web void of an accepted reading** on W4, or correction only from the phone? ([ovitrap-check.md](ovitrap-check.md))

## Proposals (not applied)
- **PR template / CLAUDE.md, one line:** "If the change alters a user flow, update its file in `docs/flows/` (steps, status, gaps) in the same PR."
- **CLAUDE.md lessons:** the mobile lessons say "Jest", but `mobile/package.json` runs `node --test`; reword to "the mobile test runner (node --test)".
