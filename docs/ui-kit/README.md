# AedesVision web UI kit

Phase 1 of the UI homologation (owner request, templates approved 2026-12-01): one kit, four
templates, one status vocabulary, and golden screens rebuilt only from them. Phase 2 migrates the
remaining screens to the kit (list at the end).

- Live gallery: `/dev/kit` (dev builds, or a preview build made with `VITE_UI_KIT=1`).
- Screenshots: [`screens/`](screens/) (1440 and 1024 px, light and dark), regenerated with
  `web/scripts/ui-kit-screens.mjs`.

## 1. Layers

| Layer           | Where                                                      | What                                                                                                                                             |
| --------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tokens          | `packages/tokens` → `web/src/styles/tailwind.css`          | Color, type, spacing, radius, shadow. Tailwind theme variables only (`bg-surface`, `text-ink-2`, `text-label`, `shadow-card`, `bg-disabled`...). |
| Primitives      | `web/src/components/ui` (shadcn, CLI 4.23.0, `radix-nova`) | Button base, Popover, Sheet, DropdownMenu, ToggleGroup, Table, Tooltip, Command, Dialog, Field... themed by the tokens.                          |
| Kit             | `web/src/components/kit`                                   | Layout primitives and templates (below). No business logic, no network.                                                                          |
| Status registry | `packages/i18n/src/status.ts`                              | `(domain, state) → { tone, labelKey }` for every domain (#448); the icon follows the tone. Shared with mobile (`statusPresentation`).            |

`cn` (`web/src/lib/utils.ts`) knows the kit font sizes, so `text-label` / `text-caption` survive a
merge with a text color. Every `cn` import goes through `@/lib/utils`.

## 2. Kit inventory

**New (`web/src/components/kit`)**

| Component                                                               | Use                                                                                                                                                  |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PageShell`                                                             | The page column: centered, max 80rem, 24 px gutters. The shell breadcrumb uses the same column.                                                      |
| `PageHeader`                                                            | Title, one-line purpose, actions (primary last).                                                                                                     |
| `Section`                                                               | The one card surface: title, optional description/actions, `inset="flush"` for maps and tables.                                                      |
| `Stack`, `Cluster`, `Grid`, `Toolbar`                                   | Spacing-scale layout: vertical flow, wrapping row, container-query columns, filter/action row on the control line. `Cluster align="end"`: fields and their button on one control line (W7 actions). |
| `FormLayout`, `FormSection`, `FieldGrid`, `FormFooter`                  | Form template: one label column for every section, two field columns, sticky footer with a status line.                                              |
| `ListPage`, `QuickView`, `QuickViewPanel`, `QuickViewButton`, `usePeek` | List template: header, saved views, one toolbar row, server table, side-panel quick view in `?peek=<code>`.                                          |
| `RecordPage`, `FactList`, `Timeline`                                    | Record template: kind, code, status, actions; main column (`children`, then `related`) and right rail (`rail` facts, then `history`).                |
| `CardTable`                                                             | Small read-only table inside a flush `Section`: compact cells, wrapping text, `priority: "low"` columns hidden while the card is narrow.             |
| `NumberCell`                                                            | A count in a table cell: tabular figures, a link to the filtered list behind it (`link: { to, search }`), an accessible name that states the filter. |
| `AreaHome`, `StatusStrip`, `Inbox`                                      | Area home: command bar, stage strip with exception badges, compact inbox with kind chips and "Ver todo".                                             |
| `AreaHome variant="index"`, `AreaIndex`                | Index variant (Settings, public portal): header and one list of sections with their status, no strip, no inbox.    |
| `AreaScan`, `AreaShortcuts`, `ShortcutList`            | Scan icon in the title row: opens scan mode (below); 40 px link rows, two columns under the inbox.    |
| `RowQuickView`                                         | A `QuickView` fed by the rows already on the page (no extra request): `facts(row)`, `status(row)`, "Abrir registro" (`record`), one `action`; a peek not on the page says so. |
| `GuardedButton`                                        | A `Button` with `blockedReason`: blocked by state or scope it stays focusable (`aria-disabled`), refuses the click and says why (tooltip + `aria-description`). |
| `DashboardPage`, `DashboardMeta`, `DashboardLoadState` | Dashboard template (#453): header with cutoff and one page-wide note, one filter toolbar row, first-load skeleton/error. |
| `FigureRow`, `FigureTile`, `FigureDelta`, `FigureUnavailable(Row)` | Headline figures: the whole tile links to its list, compact delta with full text in a tooltip, basis in an (i) tooltip, muted "—" tile with its reason. |
| `ChartSection`, `ChartDataTable`, `HorizontalBarChart` | A chart card with its equivalent table under it (disclosure, every row, single-line numbers); ranked bars in Recharts. |
| `StatusBadge`                                                           | A registry state: tone color + tone icon + translated label.                                                                                         |
| `FormSheet`                                                             | In-panel create/edit form of a list (#452): modal right panel with title and description; holds a `FormLayout surface="plain"` whose footer sticks. Unsaved input (`isDirty`, or `useFormSheetDirty` from the form inside): an overlay click does nothing and Esc, Cancelar (`FormSheetCancel` / `useFormSheetClose`) or ✕ ask before discarding. |
| `Steps`, `FormSteps`                                                    | Numbered steps (done = check, current = filled + `aria-current="step"`). `FormSteps` is the wizard header for `FormLayout steps` ("Paso 2 de 3").     |
| `QuickViewRows`, `OpenRecordLink`                                        | Like `RowQuickView` (built in parallel) but the body is any node, so facts can come from hooks; merge both in hardening. A list's `QuickView` fed by the rows of its page (`codeOf`, `rows`, `isLoading`; `title` when `?peek=` is not a human code); skeleton while loading, `notOnPage` otherwise. `OpenRecordLink` is its primary "Abrir registro". |
| `SheetForm`                                                             | `FormSheet` + `FormLayout surface="plain"` + `FormFooter` (Cancel, then the action; the blocked reason on the status line) for simple in-panel create forms. |
| `ViewLinks`                                                             | `ListPage` `views` when each view is its own address (W60 access/receipts, W65 profiles/memberships): compact links, `aria-current="page"`. |

**Kept (bespoke, still the kit's choice for that role)**

| Role    | Component                                                          | Why kept                                                                                                                                            |
| ------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button  | `ui/Button` + `ui/button-variants`                                 | 225 call sites; token heights, `loading`, guarded `aria-disabled`. Disabled is now the kit style (`bg-disabled`, no fade).                          |
| Toast   | `ui/ToastProvider` + `useToast`                                    | Guarded Undo, queueing, live regions and timers that pause on focus; 33 call sites. Sonner's wrapper (`components/ui/sonner.tsx`) is unused.        |
| Tooltip | `ui/Tooltip`                                                       | Single focusable child; used for icon-only and disabled controls.                                                                                   |
| Pill    | `ui/StatusPill`                                                    | Rendering of `StatusBadge`; direct use is for non-state labels only.                                                                                |
| States  | `ui/Skeleton`, `ui/EmptyState`, `ui/ErrorState`, `ui/InlineNotice` | The only state components (#448): 150 ms skeleton (`className` sizes maps/photos), no-data vs no-results, `ErrorState error={e}` derives text + code. |
| Fields  | `forms/TextField`, `scan/ScanField`, `ui/DateField`                | Label above, hint/error slots, blur validation.                                                                                                     |
| Table   | `data-table/*` (TanStack)                                          | Server paging/sorting/filters in the URL. Now: chips inline in the toolbar row, one-line cells, mono column headers, `?peek=` owned by every table. |

**Replaced where the golden screens touched them**

| Before                                                                            | Now                                                               |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `templates/DetailPage` (W29)                                                      | `kit/RecordPage`                                                  |
| `templates/ListPage` (W6)                                                         | `kit/ListPage` + `QuickView`                                      |
| `templates/PageFrame` + card wrapper (W10)                                        | `kit/PageShell` + `FormLayout`                                    |
| `templates/FormSection`, `FormActions`, `inventory.module.css .fields` (lot form) | `kit/FormSection`, `FormFooter`, `FieldGrid`                      |
| `HubGrid` + numbered `InventoryStepCard` (inventory home)                         | `AreaHome` + `StatusStrip` + `Inbox`                              |
| `ui/Card` (W29 cards)                                                             | `kit/Section`                                                     |
| `ShiftSummary`, `ShiftHistory`                                                    | `ShiftFacts` (rail) + one `ShiftTimeline` (lifecycle + decisions) |
| Inline tone ternaries for shift/incident state and severity                       | `StatusBadge` + registry                                          |
| Layer checkboxes above every map                                                  | `LayerControls` popover in the map's top-right corner             |

## 3. Templates

1. **Global bar** (shell): center, search/scan field opening the Ctrl+K palette, `+ Nuevo`, notifications, language, theme, user.
   The palette lists the create actions (same list as `+ Nuevo`, `shell/create-actions.ts`, by permission), and a scanned label
   (`wbf:1:<kind>:<code>`) is searched by its code.
2. **Area home** (`AreaHome`): command bar, `StatusStrip`, `Inbox`. **Index variant** for Settings and the public portal: a clean
   list of sections with their status, no inbox.
3. **List** (`ListPage`): views with counts, one toolbar row (search, "Filtros", quick tabs, chips with "Limpiar"), server table,
   `QuickView` in `?peek=`. Row click opens the quick view; the code link opens the record.
4. **Record** (`RecordPage`): kind, code, status, actions (primary last); main column for the work surface, right rail for facts
   and history; related records go in the main column.

**Record jump (#449).** Ctrl+K searches `GET /search/` by code; `discovery/record-links.ts` maps every
`RecordType` to its record page (a `Record<RecordType, …>`, so a new API type fails the typecheck until it is
placed). Types without a page (sampling point, shipment, sample, bag) open the W4 history. The first hit takes
the highlight when it arrives, so typing or scanning a code and pressing Enter opens it. `+ Nuevo` and the palette
list every create route by permission (`shell/create-actions.ts`; the new-organization wizard by
`is_platform_admin`).

**QuickView contract.** `<QuickView kind={…}>{(code) => <QuickViewPanel status actions>…</QuickViewPanel>}</QuickView>`.
The URL owns it (`?peek=<code>`): a row link or `QuickViewButton` opens it, Esc/Back close it and focus returns to
the opener (or a link to the same code when the row re-rendered). `QuickViewPanel` takes `title` when the peek value
is not a human code (W31 proposals are UUIDs: the title is the point code). A code that is not on the page shows
`kit.quickView.notOnPage`; the list stays usable. Users: W6 incidents, the lab lists (W36–W41, W54 samples) and W31
relocations.

**RecordPage slots.** `rail` = facts (`FactList`), `history` = what happened (`Timeline` in a `Section`, fed by
`GET /records/{type}/{code}/history/` for the discovery types or by the record's own endpoint), `related` = linked
records (a `CardTable` of codes) after the work surface. W29: facts → `rail`, validation timeline → `history`,
motorcycles → `related`. For the discovery types, `discovery/RecordHistoryRail` (`<RecordHistoryRail type code />`) is
the ready-made `history` slot: the latest six events in a `Timeline` and "Ver todo" to the W4 page; it renders nothing
while the record has no history or the read fails.

**Tables in cards.** Use `CardTable` (never a raw shadcn `Table`) inside a `Section`: text wraps, codes and numbers
stay on one line, and `priority: "low"` columns (sequence numbers, ranges that another column summarizes) hide
under the `@4xl` container width (896 px). Horizontal scroll inside the card remains the last resort. W29 "Motos de la
jornada" and the track segments use it.

`DataTable` keeps each column's cell identity across renders (`use-data-table.ts` reads the latest column through a
ref), so a screen that rebuilds its columns every render no longer remounts every cell (and loses the focused link).

Screenshots of #449 in [`screens/449/`](screens/449/): `palette-mixed-palette` (quadrant + sampling point hits,
`UI_KIT_PALETTE_QUERY=Q-MER-01`), `w29-record-full` (history + related slots, motorcycles table fitting its card),
`w40-results-quickview` and `w40-results-peek-not-on-page` (lab list `QuickView`, entomologist).

**Scan mode** (`AreaScan`, every area home): the scan icon opens a small popover anchored to it (not the Ctrl+K
palette). It holds one focused `ScanField` (typed code, hardware scanner + Enter, or the camera button) with the hint
"Escanea con el lector o la cámara, o escribe el código", and at most 5 record matches under it (no navigation
groups). Enter resolves through the global search (`useRecordScan`; exact code first, else the first hit) and opens the
record page like the palette jump (W4 history for types without a page). A code not found shows "No encontramos ese
código" with a link to search all records, and keeps the text. Esc closes it and returns focus to the button.
Screenshots in [`screens/scan/`](screens/scan/) (`scan-mode-scan`, mocked API via `UI_KIT_MOCKS`; the `-scan` suffix of
`ui-kit-screens.mjs` opens it and types `UI_KIT_SCAN_QUERY`).

Plus: forms use `FormLayout` (sticky footer).

5. **Dashboard** (`DashboardPage`, #453): title row with the data cutoff (`DashboardMeta`), filters in one `Toolbar` row
   (fields, active chips, "Limpiar"; the default filter is visible), notices (partial, exclusions, null reasons), a
   `FigureRow` of `FigureTile`s, then one `ChartSection` per chart. Every chart has its `ChartDataTable` under it, built
   from the same rows and units (`{ columns, rows }`; first column is the row header, numbers right-aligned and linked).
   The whole `FigureTile` is the link to the filtered list behind the figure (stretched link: label + value name it,
   underline on hover/focus, focus ring on the tile); secondary links (parts, exclusions) stay clickable above it. A
   figure without a matching list stays plain text; one without a value is a compact muted `FigureUnavailable`, grouped in a `FigureUnavailableRow` at the end of the `DashboardMeta` line ("—" and
   the reason in a tooltip). Density: a note that applies to every figure (partial period) is said once in
   `DashboardMeta`; a time basis or definition is an (i) tooltip (`hint`); a delta is compact ("+1 vs. S48",
   `FigureDelta`) with the full sentence as its tooltip and accessible name; notices go in one `InlineNotice`, one
   line each. Tiles of a row share one height: secondary facts stay on one line each (parts inline, exclusions as "Excluidos: N" with a popover). Table rows: numbers on one line, notes as a muted second line under the row header. Charts are Recharts with `--web-chart-1…4`, thin marks and direct labels; color is never the
   only cue (dash pattern, written names, map patterns). First load: `DashboardLoadState` (figure + chart skeletons, or
   error with retry); no data: `EmptyState` naming the period. Drill-down pages (W53 blocks/counts, W55 sources) use
   `DashboardPage` without figures. The public portal (W70) keeps its own layout and title block but uses `ChartSection`.
   Screens: W53, W54, W55, W56, laboratory comparison, W70 trends and map. Screenshots: `screens/453/`.

**Exceptions** (owner, 2026-12-01): the work tools keep the kit, tokens and global bar but get a task-specific layout:
W23 quadrant editor, W35 counting and photo annotation, W19 labels, W25 assignment board, W28 live map.

## 4. Rules

- **Tokens only.** No hex/rgb/oklch and no `[NNpx]` arbitrary values in classes or styles; a missing value goes to
  `packages/tokens` and the Tailwind theme in the same PR.
- **Density.** Large type only for the page title and the record code. Secondary information (labels, meta, cells, chips, help)
  uses `text-label` (13 px) or `text-caption` (12 px). Controls keep the token heights; nothing is inflated.
- **Alignment.** Everything sits on the 8 px spacing scale. Key/value rails share one baseline; toolbars align on the control
  line; form labels share one column and fields one grid; cards use 20 px padding.
- **No lonely rows.** A single chip, checkbox or short filter never takes its own line: group it with `Cluster` or `Toolbar`
  (active-filter chips sit in the toolbar row; map layers sit inside the map).
- **Feedback.** Tooltips for icon-only buttons and for disabled controls (the reason and who can unblock). Toasts for results
  (saved, sent, failed with retry) and Undo where safe. Modals only for blocking decisions and confirmations. Skeletons and
  inline states while loading; a pending mutation shows progress on the control that started it. No silent waits.
- **Status.** One vocabulary: `StatusBadge` from the registry (color + icon + text). No inline tone ternaries.
- **Tables.** One line per row; wide tables scroll inside their frame; mono uppercase headers; numbers right-aligned and linked.
- **Accessibility.** WCAG 2.2 AA in both themes; keyboard paths; 24 px minimum targets; i18n for every string.

## 5. Golden screens

| Screen                                                                | Template   | shadcn blocks / primitives used                                                                          |
| --------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------- |
| W29 shift record (`/operations/shifts/JOR-…`)                         | Record     | `table` (motorcycle and segment tables), `popover` (map layers), `tooltip` (disabled decision)           |
| W6 incidents (`/incidents`, `?peek=`)                                 | List       | `sheet`, from the **dashboard-01** data-table row viewer (drawer → sheet)                                |
| W10 new lot (`/inventory/lots/new`; the brief called it W9, the list) | Form       | shadcn form-page structure; fields stay on `forms/TextField`                                             |
| Inventory home (#445, `/inventory`)                                   | Area home  | **dashboard-01** `section-cards` (stage strip), `toggle-group` (inbox chips), `dropdown-menu` (settings) |
| Global bar + palette                                                  | Global bar | `dropdown-menu` (`+ Nuevo`), existing cmdk palette                                                       |

Screenshots (`screens/<name>-<1440|1024>-<light|dark>.png`, demo supervisor, local API): `w29-shift-record`,
`w6-incidents`, `w6-incidents-quickview`, `w10-lot-form`, `inventory-home`, `global-bar-palette`, `kit-gallery-full`.

```bash
# vite preview of a build made with VITE_UI_KIT=1 (Git Bash: MSYS_NO_PATHCONV=1), then:
UI_KIT_USER=demo-supervisor UI_KIT_PASSWORD=... node web/scripts/ui-kit-screens.mjs \
  http://127.0.0.1:5190 docs/ui-kit/screens w29-shift-record=/operations/shifts/JOR-0273 ...
```

The registry was searched (`npx shadcn search @shadcn`); it offers `dashboard-01`, `sidebar-01…16`, `login-*`, `signup-*`
and chart/calendar blocks. The sidebar blocks were not adopted: the shell sidebar already meets the owner's resizable and
collapsible requirements.

Known gaps in the golden screens:

- Inventory home: return acceptance is wired (#445). `GET /reconciliations/?pending_returns=true` lists the courier days
  with returns to accept, and each reconciliation read carries `pending_returns` (declaration, lot, destination,
  remaining). The "Con repartidores" stage badges their count; the inbox "Aceptar" row opens the W16 quick view of that
  day (`?peek=<id>`), where the warehouse accepts the quantity with the courier's signature. Stage values are record counts (lots, transfers, assignments, write-offs), not material quantities; quantities need the
  overview read model proposed in #445. "Bajas" counts the last 7 days, not the organization's epi week.
- W29: the work summary (points, readings, egg paddle, incidents, distance) waits for #444; the rail has no placeholder text.

## 5b. Area homes (#450)

Every area home is `AreaHome` (W2, lab, scheduling, operations, releases, fleet, people, regulatory, dashboards); Settings
and W69 use the index variant. Count-based homes are declared in `web/src/<area>/<area>-home.ts` as an `AreaDef`
(`web/src/area-home/area-def.ts`): stages (`{ permissions, labelKey, unitKey, link, value, sub?, badge? }`), inbox sources
(`{ kind, permissions, read, viewAll }`) and shortcuts; `AreaHomeScreen` renders them. Stages, sources and shortcuts the
profile cannot read are hidden and never fetched. Each figure is its own query (`useAreaReads`, org-scoped, active-center
filter): one failed read shows a retry on its stage or an inline notice in the inbox, the rest of the page stays. W2,
scheduling and dashboards build their stages from their existing reads (`/home/summary/`, the week cycle, the dashboard
figures with each dashboard's default period). Screenshots: [`screens/450/`](screens/450/).

Density rules (owner, 2026-12-02): no second search field (the scan icon opens the Ctrl+K palette); W2 does not
repeat the sidebar; badges read "<n> <short label>" under the figure, never a bare number beside it; an empty inbox is one
line.

Data gaps (no figure invented; listed for the backend):

- Releases: permits, devices and releases have no state filter (pending, suspended, expiring), so the stages are totals and
  the area has no inbox.
- People: no "expired training" or "pending evaluation" filter; totals only, no inbox.
- Regulatory: ARCO and data-transfer lists page by cursor without a total. A stage is exact only while the first page has no
  `next`; otherwise "—" with the reason. ARCO rows have no human code (the requester reference is personal), so no inbox;
  exports and the access log have no pending state.
- Fleet: fuel loads under review (`efficiency_status=review`) have no area-level list to link to; only blocked motorcycles
  feed the inbox.
- Scheduling: unassigned quadrants come from the full assignment list the week cycle already loads (as before).
- W2: `incidents_escalated` has no list filter; it is a line under "Abiertos" (escalated incidents are open ones), not a badge.

## 5c. Lab area on the kit (#451, #452)

Lists on `ListPage` (via `lab/LabListScreen`: row click and first cell open `?peek=`): W34, W35 history, W36–W38,
W40, W41, W72, PCR runs (row → `QuickView`, code → record) and PCR labs (no quick view: labs have no human code;
edit and activate/deactivate from the row menu). Records and wizards: PCR run on `RecordPage` (progress `Steps`,
samples `CardTable`, report; facts and history `Timeline` on the rail), PCR new run on `FormLayout` + `FormSteps`,
PCR results on `PageShell` with one `FormLayout` per tab (CSV, grid). W35 counting keeps its task layout on
`PageShell` + kit `PageHeader` (owner exception). W39 renders the shared inventory write-off workspace (migrated
with W17). Screenshots: [`screens/lab/`](screens/lab/).

Generic additions made for it:

- `FilterBar start`: controls that lead the toolbar row (W34 puts the continuous scan field and the view tabs there).
- `FormLayout steps` (wizard header) and `surface="plain"` (inside a `FormSheet`).
- `NumberCell link.params`: a count can open the record page that lists its records (PCR samples).

Number cells: PCR samples → record; sample attempts and shipment samples → the row's quick view (the results list has no
shipment filter); count history attempt → every attempt of the bag (voided included). Not linked, by design: egg count
values and material quantities (measurements, not record counts) and W72 image/box/point counts (archive contents).

Data gaps (no field invented): egg-count voids carry no reason or author (`LabCount` has `voided` only); PCR rows in the list
carry no void reason/author; shipment `source_snapshot` entries are untyped and the results list cannot filter by shipment;
external labs have no human code.

## 5f. People, community, settings, regulatory, platform and portal on the kit (#451, #452)

Lists on `ListPage` (one toolbar row, `density="compact"`): W48 users, W52 community, W5 notifications (inbox and
preferences as shadcn tabs in `views`), W3 search, W58 ARCO, W59 data transfers, W60 access log and export receipts
(`ViewLinks`), W66 API keys, W67 phones, centers, W62 rule parameters, entomology bands, W63 catalogs, W64 incident
types, W65 roles (profiles / memberships as `ViewLinks`), platform organizations. Quick views (`QuickViewRows`):
centers (code), W62 (key), organizations (slug), W52 activities (folio) and W48 (user id, see gaps).

Records on `RecordPage`: W49 person, center, organization (platform), W62 rule parameter (new version on `FormLayout`
in the main column, value in the rail), W4 history (kit `Timeline`). Wizards on `FormLayout` + `FormSteps`: W57 official
exports (data, period, recipient), center close (checklist, reason) and new organization (five steps). In-panel forms
(`FormSheet`/`SheetForm`): W48 new user, W58, W59, W66, W63 catalog item, W64 type (the URL owns the panel:
`FormSheet` takes no trigger), entomology band version. Config pages: W68 on `FormLayout` (data, brand + label preview,
sticky save), W61 retention as a `CardTable` in a `Section`, portal settings on `FormLayout`. The portal brand uses
`text-ink` (the `navy` token had no contrast in dark mode). Screenshots: [`screens/admin/`](screens/admin/).

Deviations: W65 has no shared `FormFooter`: every change is saved from its own dialog (scope, copy), so the matrix is a
list. W50 and W51 keep their workspaces (now on kit `PageShell`, `PageHeader` and `Section`); their in-panel forms
were not moved to `FormSheet` in this pass.

Number cells: centers list and center record counts → their lists (`NumberCell`). Not linked, by design: organization
user/center counts (another organization's lists are not reachable from the platform view), W52 attendance (a head
count), export receipt row counts and retention processed counts (archive or job totals, no records behind them).

Data gaps (no field invented): persons have no human code, so W49 stays `/settings/users/$id` and W48 keeps the id in
`?peek=` (backend dependency); ARCO requests, data transfers, API keys, phones, band versions and notifications have no
human code or record page, so those lists have no quick view; ARCO and transfer lists page by cursor without a total.
## 5d. Inventory on the kit (#451, #452)

- **Lists** (W8, W9, W11, W12, W14, W15, W16, W17, and W39 through the shared write-off workspace) render `kit/ListPage`.
  `inventory/InventoryListScreen` composes header, one toolbar row, the server table and `InventoryQuickView`
  (`inventory/InventoryQuickView`: the row's columns as `FactList`, status badge, "Abrir registro"). Row click opens
  `?peek=<code>`; the code link opens the record.
- **Records** (lot W10 read mode, supply W8, location W11, W12 transfer with W13 reception, W14 transfer discrepancy,
  supply discrepancy, W18 conditions) render `kit/RecordPage`; the lot rail is the safety summary, history comes from
  `RecordHistoryRail` (lot, supply, location) or the record's own events (transfer, discrepancy).
- **Forms**: new transfer and W15 delivery on `FormLayout` + sticky `FormFooter`; the W17/W39 write-off form in
  `kit/FormSheet` (`FormLayout surface="plain"` and its sticky footer). Every inventory `DataTable` is `density="compact"`.
- **Gaps (no human code in the API)**: deliveries (W15), reconciliations (W16) and write-offs (W17) keep the id inside
  `?peek` only. The record pages have no back link (kit rule); the shell breadcrumb does not carry the list's query
  string, so list filters come back through the browser Back or the code links, which keep them.
- Screenshots: [`screens/inventory/`](screens/inventory/).

## 5e. Operations, quadrants, scheduling, releases, fleet, incidents (#451, #452)

Lists on `ListPage` + `QuickView` (row click opens `?peek=`, the code opens the record): shifts, W30, W31, W22
(map in a flush `Section`, layers in `LayerControls`), W27, W32, W43, W44 and W46 (table + map of the page in a
flush `Section`), W47, W20. W25 (owner exception) keeps its board on the `ListPage` frame. Records on `RecordPage`:
W7, W21, sampling point, W23/W24 (no rail: the map editor takes the full width), W45 ("Suspender ahora" last), W46.
Wizards on `FormLayout` + `FormSteps`: W33 closure (resolve, then confirm), W27 risk import (source, file, preview).
In-panel create forms on `FormSheet` + `FormLayout surface="plain"`: W43 permit type, W32 intervention, W20 new motorcycle.
W26 is a `ListPage` (week actions, day quick tabs in the toolbar row with `?day=`, couriers × days matrix). W28 is a task layout on `PageShell`
with flush sections (owner exception). Screenshots: [`screens/ops/`](screens/ops/).

`RecordPage` renders a single full-width column when it gets neither `rail` nor `history`.

Data gaps (no value invented):

- W30 review items and W32 interventions have no human code: `?peek=` carries the item id until the API adds one.
- W32 block counts are plain numbers: blocks come as ids and no block list filters by intervention.
- W27 risk rows and W47 devices have no record page: their quick view has no "Abrir registro".
- W44/W46 page maps show only the rows on the current page (zones from `current_version.geometry`, points from
  `location`); a row without them is left off the map and stays in the table.

Nested sweep (2026-12-02, [`screens/nested/`](screens/nested/)): a quadrant sub-page (`/points/…`, `/closure`) links
the quadrant code in the breadcrumb to its record (`/quadrants/<code>/versions`); W33 blockers are one `CardTable`
and the blocked close button says why (`GuardedButton`); W7 actions sit on control lines and a closed or voided
incident shows one notice instead of idle forms; file pickers use `forms/FileField` (catalog text, not the browser's).
`ui-kit-screens.mjs` takes the button to open after `@@` in a path (`name-open=/path@@Button`).
`FormSheet` now really is 36rem (`size="wide"`: 56rem, W44/W45 permit form with its map); the shadcn sheet's
`data-[side=right]:sm:max-w-sm` had capped every panel at 24rem. `FormSheetCancel` is the footer's "Cancelar"
(W20, W32, W43). `useModalDialog` gives its initial control `autofocus`, so `showModal()` no longer focuses and
blurs the first field (that blur fired validation on open, W21 service).

## 5g. Nested routes sweep A (inventory, lab, dashboards, people, community, regulatory, settings, platform, W4)

Every route below those area homes was shot at 1440/1024, light/dark, on an isolated seeded database
([`screens/nested/`](screens/nested/), one folder per area) and judged against the kit checklist. Generic fixes:

- **Breadcrumb back to the parent record.** A record code above the current page links to its record when a route
  matches it (`/inventory/lots/L-01/conditions` → `L-01`, `/lab/pcr/PCR-…/results` → the run, center close → the
  center). A parent without a page opens its W4 history (`/lab/egg-counts/B-…/annotate` → `/records/bag/B-…`).
  The current page stays plain text.
- **`RecordPage` rail.** A rail whose slots render nothing (a record without history yet) gives its width back to
  the main column (`has-[>aside:empty]`), instead of a blank third of the page.
- **Row actions column.** The header of the icon-button column is screen-reader only; the long visible name only
  widened tables past their card.
- **Status.** Transfer holds use `StatusBadge` (`transferHold`: `active` / `released`, read from `resolution_id`).
- **Buttons in a control row.** The button base is `self-start` (so it never stretches in a column); in an
  `items-end` row add `self-end` (PCR "Agregar laboratorio") or put the button on the input line.

Local fixes: lot conditions read (no empty `center=` → 400), decimal quantities shown as typed ("400", not
"400.000000"), one custody note in the lot rail, transfer reception scan on one row and no doubled warning icon,
manifest and discrepancy lines as `FactList`, discrepancy subtitle links to its transfer, supply discrepancy list
aligned with its title, lot blocker cell on one line (first reason + "+N", full list in the tooltip), pager rows only
when there is a second page, photo-count "bag left the queue" on the page column with its way back, PCR results header
(run code links back, status beside it), W53 block drill without the repeated one-crumb trail and compact tables,
W63 catalog picker leading its toolbar row and the add action in the catalog title row, W68 languages in one row,
portal indicators in two columns, W4 type crumb translated ("Lote", not `lot`).

## 6. Lint guards (`eslint.config.mjs`)

- `no-restricted-syntax` on `web/src/**/*.{ts,tsx}`: raw colors and `[NNpx]` values in `className`, `style`, and `cn()`/`cva()`
  string literals.
- `no-restricted-syntax` (#448): a `StatusPill` tone is a literal (non-state label) or a registry value, never a ternary,
  `&&`/`??` or a computed map lookup; no local `*_TONE(S)` maps. `no-restricted-imports`: `@/components/ui/{badge,empty,skeleton}`.
- `max-lines`: 250 per file (blank lines and comments excluded).
- `complexity` 10 and `max-lines-per-function` 30 (unchanged, repo-wide).
- Existing violations are in `eslint-suppressions.json` (baseline 2026-12-01: 158 raw-value and 13 file-length
  violations in 104 web files); the count must not grow (`eslint --prune-suppressions` after fixes). The kit, the gallery
  and the golden-screen files have none.

## 7. Migration list (phase 2)

Duplicates to retire, by role:

- **Card**: `ui/Card`, `CardHeader`, `CardMenu`, `CardSkeleton` (81 importers) → `kit/Section`.
- **Side panel**: done for `lab/LabDetailSheet` (deleted) and the W31 panel (#449). `ui/SideSheet` remains for
  non-record panels: `inventory/allocation/WriteOffSheet` (form), `lab/AnnotationSettings` (settings) and
  `notifications/NotificationOverlay` (inbox); they move to a shadcn `Sheet` wrapper in #451.
- **Dialogs**: `ui/Dialog`, `ModalDialog`, `DialogFrame`, `DialogHeader`, `ConfirmDialog` → shadcn `dialog` themed, one wrapper.
- **Select/Combobox**: `ui/SelectMenu`, `ui/Combobox` → shadcn `select` / `command` combobox.
- **Tabs**: `ui/FolderTabs` → shadcn `tabs` themed as folder tabs.
- **Switch, Disclosure**: `ui/Switch`, `ui/Disclosure` → shadcn `switch`, `collapsible`.
- **Banner/InfoHint** → `InlineNotice` / `Tooltip`.
- **Templates**: `templates/DetailPage`, `ListPage`, `PageFrame`, `PageHeader`, `FormSection`, `FormGrid`, `WizardPage` → kit
  templates (wizard: `FormLayout` with a step header). `HubPage/HubGrid/HubCard` and `HomeDashboard` were removed in #450.
- **Done in #448**: every state renders with `StatusBadge` (wrappers, per-area tone maps and tone ternaries removed; lint
  guard below), one "Voided" label (`status.label.voided`), mobile reads tone + label from the registry, and the
  duplicate primitives `components/ui/{badge,empty,skeleton,sonner}.tsx` and 13 local empty/loading/error components are
  gone. The `sonner` package stays until the owner decides between it and `ui/ToastProvider`.
- **Screens**: every other W screen onto its template; list number cells use `NumberCell` (applied so far: the
  centers list counts) and small tables in cards use `CardTable`.
