# Settings (P31)

Preferences are local UI choices, owned by `PreferenceStore` and namespaced by
organization/user. One writer merges rapid choices and publishes after SQLite
commit. Native font scaling stays enabled; the large-text choice adds30% to both
shared labels and text inputs. Returning to system text removes that extra scale.

`SettingsService` reads counts from existing tables without rewriting work.
`lock()` calls the authoritative credential lock, so it neither erases pending
uploads nor extends a token lifetime. The visible pending-data explanation is
available before closing access. Storage/read errors retain a usable lock action.
The bundled app version proves only the current bundle; update service state is
unavailable until #146/B29 supplies a real signed operation/receipt.

Support is the organization-configured authenticated `support_contact` string.
It is displayed as selectable text, never interpreted as an arbitrary link,
emergency number or delivery proof. No personal identifiers or secrets are added.

See `mobile/test/settings-preferences.test.ts` and `settings-journey.test.ts`.
M10 retained release and sample drafts participate in the same pending-work count before any
event or photo exists; closing local access preserves them and their original UUID.
Native TalkBack, force-stop and real-API testing remain UNRUN.

## Sign out

`SignOutService` (`sign-out-service.ts`) ends the session so another courier can use the phone.
Order: refuse while a shift is open (`openShiftId`, the shift-open source of truth) ->
`engine.retryNow()` (the same path as "Intentar ahora": parked events go back to the queue, one pass
runs) -> count the pending work by kind (`readPendingWork`: records to send, files to verify or bind,
unfinished drafts; same query as the pending card) and refuse with that breakdown if any is left ->
`POST auth/logout/` through
`SessionRequests.run` -> `SessionRequests.end(sessionId)` (the single flight shared with a
revocation answer; it marks the session ended and clears session data once).
A failed or offline logout still ends the local session (data is already synced); the server
session then lapses or is revoked later, and the ended session's final upload settles it.
The local end runs at most once per session id: if a revocation won the race the service only
observes the session is no longer active and skips. A double tap joins the sign-out in flight.
Captured work is never discarded silently. Tests: `mobile/test/sign-out.test.ts`,
`sign-out-pending.test.ts`.

The block offers "Ver envíos" (the Envíos screen) for records and files, and "Ver borradores" for
drafts that never became a record: `features/unfinished-drafts` lists them (kind, start time, code
or place), each can be continued (the existing screen that resumes it) or discarded after a
confirmation, through its own repository's `discardDraft`. The open shift draft is continue-only
(shift evidence is never deleted). When the last draft goes, the normal sign-out confirmation opens.

## Layout (Ajustes)

One section pattern (`SettingsSection`: card, heading, content). Options (language, text size,
theme) are one row per choice with a fixed check slot, never side by side, so nothing breaks
mid-word at +30 % text. Pending work is a list of rows (label, count in tabular figures). Lock is
secondary and sign-out destructive, each with its own helper text.
