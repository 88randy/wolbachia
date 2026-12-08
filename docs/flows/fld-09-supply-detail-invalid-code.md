# Flow FLD-09: supply detail (P12) and invalid code (P21)

- **Roles:** courier (mobile P11 scanner → P12 supply detail, P21 invalid-code feedback inline in P11).
- **Goal:** the courier scans a lot label (`wbf:1:lot:<lot uuid>`, printed in W19) or types the lot code, and sees what that supply is (lot code, supply, unit, planned quantity and day, expiry with its source) from the downloaded supply plan, offline. A code that is malformed, of another kind, unknown, foreign, of another courier, retired or ambiguous gets one plain message that never reveals what the code belongs to. Reading a supply never creates an event or a stock movement.
- **Priority:** P3.
- **Status:** COMPLETO-RECORRIDO for the server path (the `supplies` bootstrap carries supplies2 metadata whose `lot_id` is the same identity W19 prints; other couriers never receive it: P0–P3). P11/P12/P21 logic is COMPLETO-AUTO (node, 46/46). Camera, torch, vibration, TalkBack and on-device layout are NOT VERIFIED (#431).

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P11 / P12)
  participant M as Phone (SQLite supply projection)
  participant API as /api/v1
  M->>API: GET /field/bootstrap/ -> supplies[] {lines: lot_id, lot_code, supply_name, unit_version_label, quantity, expiry_date, expiry_state}
  M->>API: POST /field/sync/ {cursor} -> supply deltas (same producer, supplies2)
  C->>M: scan wbf:1:lot:<uuid> or type the lot code (trim, case-folded)
  M->>M: resolveScanner: strict grammar, kind, one exact current local identity
  alt exactly one own lot
    M-->>C: P12 lot code, supply, unit, planned quantity and day, expiry + source
    C->>M: "Report a problem" -> P23 incident (no lot link) / "Scan again" -> P11
  else invalid / version / kind / unavailable / retired / ambiguous / storage
    M-->>C: P21 inline message in P11, typed text kept
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | (background) | download the supply plan | `GET /field/bootstrap/` `supplies[]` (producer supplies2, ADR 199) | one row per assignment with `lines[]` | 2 | COMPLETO-RECORRIDO (P0, P1) + pytest `test_supply_metadata_332.py` 12/12 |
| 2 | P11 (`features/scanner/P11Screen.tsx`) | scan a QR or type a code | none (local `resolveScanner`, `scanner/domain.ts:37-70`) | URL, bad grammar, bad version, wrong kind refused before any lookup | 3 or 4 | COMPLETO-AUTO (`m-07.test.ts` "M07 rejects URLs, malformed ASCII grammar…", "…typed local routes require one exact scoped identity…"); camera NOT VERIFIED |
| 3 | P12 (`scanner/P12Screen.tsx`, `use-supply-detail.ts`) | see the supply | none (re-resolves `wbf:1:lot:<id>` against the local projection on every sync, session and token change, `use-supply-detail.ts:6-30`) | lot code, supply and unit labels, quantity, day, expiry + "from the lot record" or "does not expire" | Report / Scan again | COMPLETO-AUTO (`m-07-source.test.ts` "M07 supplies2 metadata reaches P12…", `m-07-ui.test.ts` "P12 shows lot code…", "P12 keeps unknown expiry apart…"); layout NOT VERIFIED |
| 4 | P21 inline (`scanner/InvalidCode.tsx`) | code does not work | none | one of 13 messages (`InvalidCode.tsx:6-20`); unknown, foreign and wrong-courier share `field.scan.unavailable` ("We could not find that code in your work today.") | retry in P11 | COMPLETO-AUTO (`m-07-source.test.ts` "…exclude foreign or wrong-courier custody", "lot codes equal after case folding are ambiguous…", "retired identity stays explicit…") |
| 5 | P12 footer (`SupplyActions.tsx:8-31`) | "Report a problem" (only when the lot resolved) | opens P23 (`push({name: "incidents"})`) | normal incident flow FLD-13; the scanned lot is not attached | FLD-13 | NO VERIFICADO (navigation only; G1) |

## Replay evidence (isolated stack `wbflows`, 2026-12-08)

Script outside git: `scratchpad/replay/b7/r2.py` (and `explore.py`). Couriers `demo-courier-4` and `demo-courier-6`; reads only.

- **P0:** courier-4 bootstrap → 4 supply assignments (seed, 2026-11-11). Courier-6 → 1 assignment dated 2026-12-07 with 2 lines.
- **P1:** courier-4 lines: `L-MER-WOLB-05` ×3 (`expiry_state known`, `expiry_date 2027-03-07`), `L-MER-BAG` and `L-MER-PADDLE` (`not_applicable`, `expiry_date null`). Each line carries `lot_id`, `lot_code`, `supply_name`, `unit_version_label`, `quantity` ("4.000000"), no stock or remaining quantity.
- **P2:** admin `GET /lots/?code=L-MER-WOLB-05` → the same `id` as the bootstrap `lot_id` (`fd67b0e2…`). That is the UUID W19 prints in `wbf:1:lot:<id>` (`backend/reporting/services.py:36-52`, `reporting/pdf.py:195`), so a printed lot label resolves on the phone.
- **P3:** courier-6's bootstrap does not contain courier-4's lot (own-courier filter); on courier-6's phone that QR gives `unavailable`, the same message as an unknown code.
- P11/P12/P21 run only on the phone (no API call); their logic is proven by the node tests below.

## Lists, states and validations
- Typed codes: trimmed, at most 50 characters, no control characters (`domain.ts:52-55`); lot codes compare ignoring case; ovitrap short codes accept `ovt1`, `OVT-01`, `OVT-0001`.
- Two downloaded lots equal after case folding, or one lot on two lines, are ambiguous → `unavailable`, never a guess.
- Expiry: `known` shows the date and its source; `not_applicable` says "does not expire"; `unknown` or a missing label shows an explicit warning (ADR 199). Rows saved by an app older than supplies2 are unreadable until a full bootstrap commits (readiness marker).
- P12 shows a skeleton while re-reading and clears stale detail when authority changes (`use-supply-detail.ts`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | P12 works from the downloaded plan | `m-07-source.test.ts` "…one exact typed lot code resolves offline" |
| Assignment removed or scope revoked while P12 is open | detail cleared, readable metadata removed, open capture draft kept | `m-07-source.test.ts` "M07 scope removal clears readable lot metadata…"; `supply-projections.test.ts` |
| Repeated camera callbacks / screen left during a read | one callback per session; late results fenced | `m-07.test.ts` "M07 duplicate callbacks have no effects…" |
| Camera permission denied or camera fails | typed entry stays available, settings/retry offered | `m-07-ui.test.ts` "P11 a typed code is always offered…"; `scanner-camera-stability.test.ts` |
| Local storage failure | `storage` message (danger tone), no destination | `m-07-source.test.ts` "…storage failures cannot yield resources" |
| Session locked or replaced | detail re-resolved under the new session; nothing shown for the old owner | `use-supply-detail.ts:24-28`; `m-07-wiring.test.ts` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-08 |
|---|---|---|---|
| Mobile | `m-07.test.ts` (5), `m-07-source.test.ts` (10), `m-07-ui.test.ts` (5), `m-07-wiring.test.ts` (19), `scanner-entry-points.test.ts` (2), `scanner-camera-stability.test.ts` (2), `supply-projections.test.ts` (3) | `cd mobile && node --experimental-strip-types --disable-warning=ExperimentalWarning --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test test/<file>` | 46/46 pass |
| Backend | `tests/test_supply_metadata_332.py` (12) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | pass (95/95 combined run) |
| Web | none (phone only) | — | — |

## Gaps found in this flow
- No defect found on the server path or in the phone logic.
- **FLD-09-G1:** "Report a problem" on P12 opens the generic incident screen without the lot (`mobile/src/features/scanner/SupplyActions.tsx:17-19`); the courier must describe the lot by hand and the office cannot filter incidents by lot. The scanner README states it on purpose ("does not manufacture a supply incident link"). Blocks integral test: no. Production: no. Destination: backlog (attach the lot as incident context once incidents support a resource link).
- **Phone (NO VERIFICADO, #431):** scanning a printed W19 lot label with the S24 camera, torch, vibration after a good read, P12/P21 at 130 % text with TalkBack, both themes.

## Data left on `wbflows`
- None (reads only). Logins created ordinary sessions for `demo-courier-4`, `demo-courier-6` and `demo-admin`.

## Questions for the owner
- Should P12 show what the courier still holds of that lot (received minus used), or only the planned quantity as today? ADR 199 forbids deriving stock from plan quantities, so it needs a server figure.
