# M04 shift opening and operational authorization

This folder owns the durable shift-opening draft, local opening event, safety
checklist, odometer/map preparation and departure gate. See `mobile/README.md`
for the existing behavior, unavailable production map/photo seams and device limits.
An opening stored on the phone is distinct from server receipt or review.

## Recover an open shift after phone data loss (#383)

Bootstrap and every changes page publish optional `open_shift` metadata through
the existing DayStore transaction. Its KV snapshot is owner/session/scope bound;
a full bootstrap hydrates this consumer after an upgrade, and revocation clears
only the downloaded snapshot. No SQLite schema or transport changes are needed.

An own server shift that differs from the local opening blocks the opening wizard.
The recovery notice shows the actual shift/motorcycle codes and opening date in
the organization's time zone. A required closing odometer and optional note stay
in the existing durable opening draft. Failed local writes retain visible input,
bound to the original server shift identity. Recovery queues ordinary `shift.close`
with the server UUID. The screen shows its downloaded opening odometer, warns on
a decreased closing reading and blocks Continue until that reading is corrected.
Inputs are disabled while saving. Only a successful close explicitly resolves
buffered edits still targeting that recovery; removed or changed snapshots do not
discard unsaved input. A close returned for review can still be edited and retried.
Pending or accepted closes suppress the gate. An errored close offers retry of
that exact immutable event through the existing outbox transition; unrelated
parked events remain unchanged. Rejected or reviewed closes permit a fresh
recovery event while retaining original evidence.

The close and its next-opening time boundary commit together. That boundary names
the exact opening event, survives restart and is consumed atomically by that open,
whose `device_time` is strictly later even with an unchanged/corrected device clock.
A background projection change invalidates the original opening/closing SQL guard.
`shift_already_open` uses explicit recovery: a successful full bootstrap precedes
replacing its rejected draft; bootstrap failure preserves the original draft/event.

If the phone retains a non-rejected opening A and downloads a different open
shift B, Home blocks recovery. A `sent` opening is superseded (#393): additive
schema26 `shift_superseded` archives A's draft and B's UUID, and the slot trigger
lets that archived opening yield. One transaction archives and yields, guarded by
the exact facts read, so a late local close of A, a projection change or a restart
leaves the opening untouched. A's events (including unsent ones) stay in the outbox
and the track no longer follows A. Pending, sending, errored, reviewed or closed
openings keep their own paths: the notice offers only "Close day" for them. A queued
or sent local close takes precedence over the recovery gate on Home.

A recovery close left in `error` resends its original immutable payload on retry, so
the form shows those exact values read-only (`recoveryParked`) and ignores edits.

`shift-recovery.test.ts` covers the gate/bypasses, server UUID and event ordering,
deferred projection race, bootstrap failure/fallback, terminal-close retries,
failed-input ownership and file-backed restart. Native rendering, TalkBack, Android
force-stop and live-API/device qualification remain unrun.
`shift-recovery-superseded.test.ts` covers the retained-opening blocker and the
local-close/start/recover/reopen journey with B's server UUID.
`shift-recovery-ui.test.ts` covers the blocker copy and single close-day action,
the absence of a recovery form for a retained opening,
read-only saving inputs and opening-odometer guidance/Continue gating in both
languages and themes at 130% text. These are native host-prop checks, not device
or visual qualification.

## Coherent gate read and original proof (#253)

`ShiftOpenService.read()` preserves its public ShiftSnapshot result. It delegates
to `readWithGuard()`, which also returns an internal SQL guard for the exact durable
facts passed to the existing gate logic. It can return a blocked snapshot: callers
must validate it rather than treating possession of the guard as permission.

`ShiftOpenStore.readGateFacts()` / `gate-facts.ts` use one SELECT for:

- the raw shift draft and its saved opening-event link;
- the actual opening identity, local status and server result_code;
- the current raw safety catalog and map preparation values.

The same SOURCE/FACTS definitions project those values and compare their originals
in the guard. The singleton LEFT JOIN preserves catalog/map reads before any shift
state exists. Existing write methods and KV key values are unchanged; catalog/map
key constants are shared with the coherent read.

The service applies the existing `departureGate`, opening outcome override and
`canDepart` calculation to those parsed facts. No checklist/map/odometer validation
is copied into SQL. `lastOdometer` affects a warning only; rules tokens, attempts,
retry metadata and result params are not departure-gate inputs and are excluded
from the guard.

M08 `readCaptureShift()` validates that same snapshot with `captureShiftId()` before
camera acquisition and retains its original guard through the final partial
reference UPDATE. A late severe server review cannot be hidden by an unchanged
shift UUID, attachment generation or M08 assignment. A later read may fail early
but cannot replace the original proof to bless an older camera result. No file or
network I/O runs under a database/auth/projection lock.

Any compared input change, including a benign status/result transition, rejects
the in-flight photo conservatively. Its private bytes/journal remain, and only the
still-current request can reload/retry. No automatic adoption or false Saved occurs.
This is a documented partial-delivery tradeoff awaiting MO01 qualification.

## Verification and scope

The existing shift-opening policy suite owns the gate cases. The actual file /
SQLite publication journey in `mobile/test/attachments.test.ts` adds a real
ShiftOpenService/Store opening and public outbox claim→severe_check review at the
last SQL boundary, with unchanged generation/assignment. It also checks catalog/map
availability before start. No duplicate gate matrix or manual status SQL is used.

This authorization read does not touch the odometer photo (#260, below). No schema,
auth policy, queue or scheduler changes are introduced. Native camera/lifecycle/SQLCipher/API/accessibility qualification remains UNRUN;
see [#253 qualification](../../../../docs/qa/native-photo-253.md).

## Odometer photo as durable evidence (#260)

`createShiftOpen` receives the shared `createNativePhotoAcquisition` port and the owned-file
journal. `capturePhoto(signal)` runs the camera outside the write queue, adopts the file into the
owner-bound journal, and only then appends its UUID to `draft.photoRefs` (now evidence UUIDs; old
camera URIs are ignored by `photoIds`). The append is one SQL UPDATE guarded by the same draft id and
motorcycle plus the file's capture authority, so a replaced draft or motorcycle cancels the photo.
`open()` declares `payload.evidence_ids` (backend `ShiftOpenPayloadSerializer`, linked by
`uploads.linking` like `fuel.load`) and binds exactly those files to the opening event in the same
transaction as the Save; a missing file fails the whole Save. Without photos the payload is unchanged.
The opening waits for its files to verify through the existing evidence eligibility rule.
Tests: `shift-open-photo.test.ts` (real files and SQLite, restart, replaced motorcycle).
Native camera and live upload remain device qualification.
