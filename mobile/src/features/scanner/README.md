# M07 QR routing (#136)

P11 and inline P21 feedback share the strict M08 `wbf:1:<kind>:<uuid>` parser.
Camera input never becomes manual input and never opens a URL. Explicit human-code
entry resolves one exact current downloaded code; ambiguous codes remain unavailable.
Home, the existing M08 scanner route and bag capture use the same native scanner.

One scanner session admits one callback at a time. Repeated callbacks only change
feedback. Retry rearms explicitly, so a later legitimate capture of the same UUID
is possible. Native permission uses the existing receipt scanner lease; lock,
background, session changes and unmount retire pending continuations. Denial or
camera failure retains manual input and offers settings/retry. Torch is an explicit
CameraView control. A short Android vibration follows successful local routing.

Resource reads use the existing canonical projection writer and original
owner/session/capture context. Ovitraps pass the current physical/point/quadrant
paired-scope resolver. A bag additionally needs an unsaved current capture and a
current assignment for that same point; historical draft assignments grant nothing.
Lot reads use the existing B10 own-courier, organization, permission and paired-scope
boundary. Unknown, foreign and wrong-courier records share unavailable feedback.
Only an already authorized retired identity gets the retired state.

Opening an ovitrap/bag awaits the M08 durable draft writer and checks current
authority and exact resolved identity again before navigation. Scanner routes pin
the clicked draft UUID; generic entry latches its first loaded UUID. Pending input
flushes under that UUID before a scanner edit, and successful navigation returns
through the originating stack. Failed origin reads retain a local retry action.
Bag QR mapping uses the current assignment while preserving the draft's original
assignment. Scanner reads create no event or stock movement.
Existing M08 Save and M02 outbox own capture/retry; there is no new migration, queue,
API or dependency. Storage failures produce no successful destination or delivery
claim. P12 re-reads authority on sync/session changes and clears stale detail while
loading. Reporting opens the existing P23 incident flow; it does not manufacture a
supply incident link or auto-submit a report.

## Future-day warning (#388 part 1)

Scanning an ovitrap whose pending check is scheduled for a future local day shows
an informative warning before any capture draft is written. A current-week check
due today or earlier takes precedence over a future check for the same point.
Continue rechecks the current task/date, physical identity and interaction lease;
Cancel returns to the scanner's origin without changing local work. Lock, token
changes, backgrounding and unmount settle any outstanding choice as cancelled.
Both camera and typed-code entry use this path; label binding and lifecycle flows
retain their existing behavior.

Early reason (#391): the warning lists the downloaded `early-capture-reason` items.
Continue needs one (Other also needs its note); a catalog stored before #391 offers
none, so Continue proceeds without a reason. A pending draft of the same ovitrap offers the list of
its own catalog (its envelope sends that `catalog_version`), not the newer download. The choice is written into the new (or
the pending same-target) check draft as `earlyReasonCode`/`earlyReasonNote` and the
check payload sends `early_reason_code`/`early_reason_note`. The server alone decides
whether the capture is early and sends it to office review.

`test/m-07-wiring.test.ts` covers warning/cancel, Continue with the unchanged
payload, today's-task precedence and retirement/reprogramming while choosing.
`test/m-07-ui.test.ts` checks localized text and the two large actions in both
themes at 130% host font scale. Native camera, TalkBack and S24 layout remain
unverified by these Node tests.

## Current producer limits and design deviations

- `release-device` uses the actual permits2 capture projection and routes to
  P18/P19 (#139), without touching an ovitrap draft. That feature rechecks the
  explicit task/permit binding, actual custody and safety before Save. Unknown,
  foreign and unavailable identities remain opaque.
- A `sample` QR supplies a candidate UUID to P20's existing capture reader. New
  capture needs the current authenticated owner, paired cached sample authority
  and active shift; an owned saved sample can reopen read-only after shift close.
  No downloaded sample/container is fabricated for a new QR. Source, method and
  origin are selected from authentic downloaded facts before Save. Human sample
  code is entered in P20 and is independent from the canonical QR UUID. This route
  does not read, flush or mutate an unrelated ovitrap draft.
- Supplies2 ([#332](https://github.com/88randy/wolbachia/issues/332), ADR199) adds per line
  `lot_code`, `supply_name`, `unit_version_label`, `expiry_date` and `expiry_state`
  from real records. P12 shows the lot code, supply/unit labels, the planned quantity
  and day, and the expiry with its source ("from the lot record"), or "does not expire"
  only for `not_applicable`. `unknown` expiry and any missing label show explicit
  warnings; it never invents stock/remaining quantities or converts packaging. Typed
  lot codes are trimmed and compared ignoring case; two downloaded lots equal after
  that, or one lot on two lines, stay ambiguous and unavailable, like unknown, foreign
  and wrong-courier codes. A row stored without the fields reads as not recorded.
  The local projection requires the `supplies2` readiness marker: rows saved by an
  older app are unreadable until a full bootstrap commits new rows and cursor together.
- S06's foreign-courier name/code disclosure is replaced with generic unavailable
  feedback, as required by #136. P21 recovery stays inline with P11 so entered text
  and scanner context remain available. The scrollable native form preserves actions
  at large text sizes; full-camera visual/device qualification remains unrun.
- Bags still require the explicitly downloaded M08 assignment seam; no new bag
  bundle producer is fabricated. The production seam's existing readiness limits apply.
- Bag labels (#372): the pool of unused bag labels (`GET /field/bag-labels/`) is downloaded with
  the ovitrap pool (`label-download.ts`), also while a capture is open, and kept in its own KV
  key. At the bag step a scanned `wbf:1:bag:<uuid>` in the pool, or a typed short code in the pool
  (trimmed, uppercased), fills the code and the check sends `bag_code` + `bag_label_id`. A typed code
  outside the pool sends `bag_code` only and the server decides; a scanned uuid outside the pool asks
  for the printed code. Works offline.

## Acceptance criterion to test

| Criterion                                                                                                      | Evidence                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Five-kind grammar, malformed/URL/version/UUID, manual exact code, wrong kind                                   | `test/m-07.test.ts` parser and resolver matrix                                                                                |
| Unknown/foreign/wrong courier, real unit/lot pins, ambiguity/retired                                           | `test/m-07-source.test.ts` canonical SQLite resources and typed lot route                                                     |
| Duplicate callbacks and cancelled late continuations                                                           | `test/m-07.test.ts` deferred callback lease; existing `test/m-05-scanner.test.ts` permission denial/session lease used by P11 |
| Typed bag/ovitrap route, manual provenance, no routing event/inventory mutation                                | `test/m-07-wiring.test.ts` real M08 writer and canonical local projections                                                    |
| Local save/restart/retry original UUID once; failed write has no destination                                   | `test/m-07-wiring.test.ts` cold service recreation, existing outbox and scripted sync                                         |
| Localized named manual controls, large targets and truthful P12 metadata across both themes at 130% host scale | `test/m-07-ui.test.ts` actual component host-prop matrix; no native rendering claim                                           |
| supplies2 metadata, typed lot code (case/trim), foreign/ambiguous codes, legacy readiness, scope removal keeps draft | `test/m-07-source.test.ts` canonical SQLite bundle and readiness marker |
| P12 lot code, labels, expiry provenance, unknown vs. not applicable, missing metadata | `test/m-07-ui.test.ts` both locales/themes at 130% |
| TalkBack, 130% text, light/dark and es-MX/en native journey                                                    | UNRUN; Node host checks cannot qualify native layout or hardware                                                              |

The cold-service test uses the production SQLite schema in Node; it does not prove
native SQLCipher force-stop disk behavior or a real-API journey. Camera/torch,
permission/settings, TalkBack, screenshots, real uploads/API and both MO01 device
profiles remain unrun under [#130](https://github.com/88randy/wolbachia/issues/130).
No phone installation or deployment is authorized by this feature.

Native interfaces were checked against installed Expo Camera58.0.14 and React
Native0.88.1 types and official [Camera documentation](https://docs.expo.dev/versions/latest/sdk/camera/),
[Linking.openSettings](https://reactnative.dev/docs/linking#opensettings) and
[Vibration](https://reactnative.dev/docs/vibration). Hardware performance is not certified.
