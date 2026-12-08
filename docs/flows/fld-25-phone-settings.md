# Flow FLD-25: phone settings and diagnostics (P31)

- **Roles:** courier (mobile P31 "Ajustes" from the top bar or Help; "Información técnica" from Help; developer tools only in builds with `EXPO_PUBLIC_DEV_TOOLS=1`).
- **Goal:** the courier changes local preferences (language, dark mode, large text), sees what is still on the phone (pending events, files, drafts), the organization's support contact and the running app version, and can close local access without losing work. Help → "Información técnica" lists the last failed local saves without personal data. In development builds a test record exercises the sync and the inbox "Con problema" path. The server address can be set only on a fresh phone, at sign-in.
- **Priority:** P3.
- **Status:** COMPLETO-AUTO for P31, the diagnostics log and the server address guard (node 23/23); the server part of the diagnostic test event is COMPLETO-RECORRIDO (S1, S2), but the event is rejected for another reason than its code says (FLD-25-G1). The demo organization has no support contact, so P31 shows "No contact configured" (G2). The update state is "unavailable" until #146 (FLD-24). On-device rendering is NOT VERIFIED.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P31)
  participant M as Phone (PreferenceStore, SQLite, outbox, KV diagnostic_log)
  participant API as /api/v1
  C->>M: language / dark mode / large text (+30 %)
  M->>M: one writer per organization+user, published after commit
  C->>M: open P31 -> SettingsService.read(): pending events, files, drafts; support_contact; app version
  C->>M: "Close local access and retain work" -> AuthController.lock() (P2 next time)
  C->>M: Help -> Información técnica -> last 20 failed-save lines (KV diagnostic_log)
  opt dev build only
    C->>M: "Add test event" -> record.void of a random UUID
    M->>API: POST /field/sync/ {events: [test]}
    API-->>M: rejected invalid_payload {reason_code: required} (G1) -> inbox "Con problema"
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P31 (`screens/SettingsScreen.tsx`) | change language, dark mode, text size (`SettingsPreferences.tsx`) | none | per organization/user preference, survives restart; failure keeps the choice and offers retry | — | COMPLETO-AUTO (`settings-preferences.test.ts` 3/3); NOT VERIFIED on device |
| 2 | P31 "My screens" (`PersonalScreensRow.tsx:14-23`) | open history (P29) or training (P30) | none | navigation | FLD-18 / FLD-19 | NO VERIFICADO (navigation only, no test) |
| 3 | P31 safety (`SafetySection.tsx`, `settings-service.ts:25-57`) | read pending work, support, version | none (SQLite counts; `support_contact` from the signed-in profile) | counts of pending/sending/error events, unverified or unbound files, unsaved drafts of 8 kinds; "No contact configured…" when empty | inbox P28 | COMPLETO-AUTO (`settings-journey.test.ts` 2/2); support empty in demo (S0, G2) |
| 4 | P31 | "Close local access and retain work" | none (`AuthController.lock()`) | phone locked; credentials, drafts, files and outbox kept; next open asks PIN (ACC-03) | P2 | COMPLETO-AUTO (`settings-journey.test.ts` "closing local access explains pending work and retains credentials, draft, files and original UUID"). Sign-out is ACC-04, in progress on branch `develop-mobile-logout` |
| 5 | P31 update state (`UpdateSupportCard.tsx:6-18`) | see app version and update state | none | running bundle version; updater `unavailable` | — | FALTANTE by design until #146 (FLD-24) |
| 6 | Help → "Información técnica" (`features/diagnostics/DiagnosticsScreen.tsx`) | read last failed saves | none (KV `diagnostic_log`, last 20 lines, `diagnostic-log.ts`, `diagnostic-sink.ts`) | lines like `Código: SQLITE_CONSTRAINT_NOTNULL attachment_event.evidence_id [INSERT attachment_event]`, values and ids masked | — | COMPLETO-AUTO (`diagnostics.test.ts` 8/8) |
| 7 | P31 dev tools (`DevToolsSection.tsx`, shown only when `DEV_TOOLS_ENABLED`) | "Add test event" | `POST /field/sync/` with `settings/test-event.ts` | server answers `rejected`; the inbox shows it under "Con problema" | P28 | server COMPLETO-RECORRIDO (S1, S2); phone NO VERIFICADO (no test covers `test-event.ts`); G1 |
| 8 | P1 connection panel (`screens/auth/LoginConnectionPanel.tsx:27` → `ServerSection.tsx`) | set or reset the server address | none (local guard) | allowed only on a fresh phone; refused once an identity is bound; release builds refuse `http` | — | COMPLETO-AUTO (`server-settings.test.ts` 10/10) |

## Replay evidence (isolated stack `wbflows`, 2026-12-08)

Script outside git: `scratchpad/replay/b7/r1.py`. Courier `demo-courier-4` (phone login).

- **S0:** `me.organization.support_contact` → `""`; `me.support` → `{contact: "", work_phone: "+15555550100"}`. P31 reads only `support_contact` (`settings-service.ts:35`), so it shows "No contact configured. Ask your supervisor for help."
- **S1:** the exact envelope of `buildTestEvent` (`record.void`, `rules_version`/`catalog_version` `"test"`, `payload {reason: "Mobile bootstrap test record"}`, random `voids_event_id`) → 200, result `rejected`, `code invalid_payload`, `params {fields: {reason_code: ["required"]}}`. The comment in `test-event.ts:6-8` expects `void_target_not_found`; the server now requires `reason_code` first (`backend/field_sync/handlers/void.py:65`).
- **S2:** the same event id sent again 2.5 s later → the same stored result (idempotent).
- The rest of P31 is local to the phone; no server call to replay.

## Lists, states and validations
- Preferences: one writer merges rapid choices and publishes after the SQLite commit; system font scaling stays on, large text adds 30 % on top.
- Pending work: events in `pending`, `sending`, `error`; files not `verified` or not bound; drafts without an event (shift open, ovitrap, lifecycle, supply receipt, fuel, incident, release, sample).
- Support contact: shown as selectable text, never turned into a link or a dial action.
- Diagnostics: at most 20 lines of 240 characters; UUIDs, long numbers and quoted text masked; JSON parse errors dropped.
- Server address: initial provisioning only; a bound phone refuses changes with a localized reason.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Reading counts fails | error state with retry; lock stays available | `settings-service.ts:29-30`; `settings-journey.test.ts` |
| Session locked while P31 reads | read refused ("Settings owner unavailable") | `settings-service.ts:26-30` |
| Preference save fails | choice kept, retry offered | `settings-preferences.test.ts` "failed preference persistence retains selected values and permits retry" |
| App restarted | preferences and diagnostic lines reload | `settings-preferences.test.ts`, `diagnostics.test.ts` "keeps the last lines on the phone and reloads them" |
| No network | everything in P31 is local; the test event waits in the outbox | README; FLD-23 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-08 |
|---|---|---|---|
| Mobile | `settings-preferences.test.ts` (3), `settings-journey.test.ts` (2), `diagnostics.test.ts` (8), `server-settings.test.ts` (10) | node test runner (brief command) | 23/23 pass |
| Backend | `tests/test_sync_void.py` (22, includes `test_a_void_needs_a_target_and_a_reason`) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | pass (95/95 combined run) |
| Mobile | `settings/test-event.ts` | none | no test |

## Gaps found in this flow
- **FLD-25-G1:** the diagnostic test event is out of date. It sends `payload {reason}` without `reason_code` (`mobile/src/screens/settings/test-event.ts:16`), so the server rejects it with `invalid_payload` / `reason_code: required` (S1) instead of the `void_target_not_found` its comment promises (`test-event.ts:6-8`). The "Con problema" path is still exercised, but the message the tester sees is a form error, which hides whether a real void target check works. No test covers the file. Blocks integral test: no (dev builds only). Production: no. Destination: backlog (send a catalog `reason_code`, add a node test).
- **FLD-25-G2:** the demo organization has no `support_contact` (S0), so P31 shows "No contact configured" on every phone, although `me.support.work_phone` is set and P31 never shows the work phone. Blocks integral test: no (but the support step shows the empty state). Production: yes if W68 is not filled before go-live. Destination: #431 (checklist item: set the support contact in W68 before the field run, then check P31).
- **FLD-25-G3:** P31 shows the running version only; update state is always `unavailable` (`settings-service.ts:11,37`). Same root as FLD-24. Blocks integral test: see FLD-24. Production: yes. Destination: #146.
- **Phone (NO VERIFICADO, #431):** P31 and "Información técnica" on the S24, large-text and dark mode applied across screens, lock → PIN unlock, a dev build sending the test event and showing it in P28.

## Data left on `wbflows`
- `demo-courier-4`: one rejected sync result for test event `d2975b12…` (`invalid_payload`), visible in that device's sync results only; no domain record.

## Questions for the owner
- Which contact should couriers see in P31: the support contact text, the work phone, or both?
- Should the diagnostic test event exist in the APK used for field tests, or only in developer builds as today?
