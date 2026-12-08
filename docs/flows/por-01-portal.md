# Flow POR-01: public portal home, map and trends (W69, W70)

- **Roles:** anyone, no sign-in (decision 179, `docs/decisions.md:184`); `government` holds only `portal.read`, which no view requires. The admin switches the portal and its sections in REG-06.
- **Goal:** at `/portal/<slug>` show up to four aggregate figures (releases, quadrants covered, readings, egg positivity), weekly releases (W70 trends) and release coverage per quadrant (W70 map), each with a data cut-off. Small cells are protected ("Dato protegido") with complementary suppression; voided sources never count; every chart has a table.
- **Priority:** P2.
- **Status:** PARCIAL. The public API and its protections are COMPLETO-RECORRIDO: suppression, voided readings and counts excluded, open recounts excluded, 404 when off, no-store, throttle 30/min. Portal Vitest passes 5/5. On the demo data **every** non-zero number is protected; only quadrants with no releases show 0 (G1), so the integral test cannot see a single published figure; unsuppressed rendering is only COMPLETO-AUTO.

## Diagram

```mermaid
sequenceDiagram
  actor P as Public visitor (W69/W70)
  participant API as /api/v1/portal/<slug>
  P->>API: GET /portal/demo/
  API-->>P: organization, enabled_indicators, indicators {values, suppressed, cutoff}
  P->>API: GET /portal/demo/releases-by-week/ (only if enabled)
  API-->>P: rows[{week_start, area_code, releases, quantity, suppressed}]
  P->>API: GET /portal/demo/coverage/ (only if enabled)
  API-->>P: areas[{area_code, geometry, releases, suppressed}]
  Note over API: one org-wide mask (k=PORTAL_MIN_CELL) before any scope; 404 when off; no-store
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W69 `/portal/$orgSlug` | open | `GET /portal/{slug}/` (`portal-data.ts:152-171`) | 4 cards: value, "Dato protegido" or "no data"; cut-off | 2, 3 | COMPLETO-RECORRIDO (A1) + Vitest |
| 2 | W70 `/portal/$orgSlug/trends` | weekly chart + table + CSV | `GET /portal/{slug}/releases-by-week/` | rows per week × quadrant; a hidden child hides the whole week (`portal-data.ts:90-120`) | — | COMPLETO-RECORRIDO (A2) + Vitest |
| 3 | W70 `/portal/$orgSlug/map` | map + table | `GET /portal/{slug}/coverage/` | polygons with a protected level | — | COMPLETO-RECORRIDO (A3) + Vitest |
| 4 | logo | header image | `GET /portal/{slug}/logo/` | 404 when the org has no logo | — | COMPLETO-RECORRIDO (A4) |
| 5 | wrong slug, portal off, section off | — | same | 404, own "not available" state (`isPortalMissing`) | — | COMPLETO-RECORRIDO (A4, REG-06 R4/R5) |

## 12-01 audit findings, checked again

| Finding | Now | Evidence |
|---|---|---|
| No small-cell suppression although decision 179 requires it | fixed (#439) | `backend/privacy/suppression.py` (k ≥ 2, default 10, complementary margins); A1-A3, C1 |
| Voided readings counted | fixed | C2: 907 raw readings, 905 effective = sum of portal cells (`portal.py:174` `effective_effects`) |
| Lead default: positivity from lab counts like W53 | applied | `portal.py:173-189` reuses W53 `aggregates()` over current, non-voided counts, without the per-reader blind filter (`docs/portal-privacy.md`) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts: `scratchpad/replay/b6/por0.py`, `por_orm.py` (read-only ORM), `por_throttle.py`.

- **A1:** anonymous `GET /portal/demo/` → 200, `Cache-Control: no-store`, policy `portal.suppression.v1:k10:openqa1`, all 4 values `null` with `suppressed: true`, `cutoff: null`.
- **A2:** `releases-by-week/` → 16 rows (weeks starting 2026-11-09, 11-16, 11-23 and 12-07, by quadrant), all `releases: null, quantity: null, suppressed: true`.
- **A3:** `coverage/` → 9 quadrant polygons: Q-MER-01..06 `releases: null, suppressed: true`; Q-MER-07, Q-MER-08 and WBF-01 (another agent's quadrant) `releases: 0, suppressed: false` (no releases: a real zero).
- **A4:** `logo/` → 404 (demo has no logo); `/portal/nope/` → 404.
- **C1 (ORM, why everything is hidden):** 16 release cells, each with **1** contributor (distinct schedule task) → all 16 hidden. 76 reading cells with 1..16 contributors (distinct ovitraps); 31 hidden after complementary suppression (W41 has 1-4 ovitraps per quadrant, Q-MER-01 has 8 per week). 64 positivity cells, all hidden. Home totals are withheld when any child cell is hidden (`portal.py:198-199`).
- **C2:** readings raw 907, effective 905 (2 voided or unapplied excluded). Egg counts raw 162, non-voided 161, public 160 (one with an open recount request excluded, `PORTAL_EXCLUDE_OPEN_BLIND_COUNTS=true`). Positivity cells: 114 positive of 160 counted.
- **T1:** 35 anonymous calls in one minute → 30 answered, 5 × 429 `throttled`, `Retry-After: 60`.
- The government user has no use for its login: the portal is public; `portal.read` guards nothing (`inventory.md:338`).

## Lists, states and validations
- No query filters on the public API (`docs/portal-privacy.md`): nothing can bypass the mask. The web merges quadrants into one row per week; one hidden quadrant hides the week.
- States: loading, "portal not available" (404), protected ("Dato protegido" / "Protected figure"), no data, measured zero. Each chart has a table (`use-portal-tables.tsx`); CSV keeps the protected state (`weeks-csv.ts`).
- One cut-off for the home, not one per figure as W69 asks (`docs/web-screens.md:105`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Admin disables the portal or a section | next read is 404 (no-store) | REG-06 R4, R5 |
| A source is voided | next read drops it | C2; `test_portal_privacy_439.py` |
| Abuse / scraping | 30 requests per minute per client IP | T1 |
| Behind a proxy | per-IP throttle needs `DRF_NUM_PROXIES` (required in `config/settings/prod.py:30`) | code read; #18 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/portal/portal-privacy.test.tsx` (5: hidden week, protected vs zero vs no data, map level, tables, CSV) | `cd web && npx vitest run src/dashboards src/portal src/settings/SettingsPage.test.tsx` | 5/5 pass (63/63 in the run) |
| Backend | `test_portal_privacy_439.py`, `test_regulatory_screens.py`, `test_institution_api_440.py` | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` (12 files) | 127 passed |

## Gaps found in this flow
- **POR-01-G1:** with `PORTAL_MIN_CELL=10` and contributors = distinct release tasks or ovitraps per quadrant-week, the demo portal publishes no non-zero number (A1-A3, C1). Release cells will rarely reach 10 tasks per quadrant-week. Home totals cover all history and are withheld if **any** past cell is small (`backend/privacy/portal.py:198-199`, `:214`), so one small early week hides the lifetime totals forever. Blocks integral test: yes (nothing to verify on screen). Production: yes (the portal would publish nothing). Destination: #431 (checklist: owner decision on threshold, unit and period of the totals; demo data or a lower demo threshold to exercise the published state).
- **POR-01-G2:** one cut-off date for the whole home instead of one per figure (W69 design). Blocks: no. Destination: backlog.
- **POR-01-G3:** portal JSON is hand-parsed with `asRecord` and `geometry as unknown as Polygon` (`web/src/portal/portal-data.ts:122-139`) although the schemas are typed. Blocks: no. Destination: #376.
- **Data left on `wbflows`:** none. The throttle counter for 127.0.0.1 expires in 60 s.

## Questions for the owner
- What is the minimum cell size for the public portal, and what is a contributor for releases (release task, release point, block)?
- Should the home totals be "since the program started" (any small week hides them) or "last N weeks"?
- Is the government login needed at all, given the portal is public?
