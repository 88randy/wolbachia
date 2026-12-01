# P33 courier calendar (#373)

Read-only and offline. `CalendarService.read()` composes the P29 history read
(`entries` + D1 `unscoped`) with the downloaded tasks of `DayBundleService.read()`
and the organization profile (time zone, epi week). No network call, no write,
no migration.

`domain.ts` is pure: `buildCalendar` keys every item by its local date in the
organization zone (invalid or missing zone: `DEFAULT_TIME_ZONE`), keeps today and
the 29 previous days (`CALENDAR_WINDOW_DAYS`, within `LOCAL_RETENTION_MS`) plus dates up to the last downloaded
task, and lays out month grids from the epi week start (`mmwr` Sunday, `iso` or
missing Monday). #374: the rest of the current epi week is always in the window (an
empty later day says "Sin tareas este día"), and an incomplete task stays `scheduled` until
its epi week ends, then reads `missed` (or `unconfirmed`), using `day/epi-week.ts`.
`calendarStatus` follows the issue's status table; D2 accepted
decisions arrive from P29 as `reviewed`. An unparsable device time is listed last
on today and never marks the grid.

`calendar-reads.ts` guards the hook (`use-calendar.ts`): latest read wins; auth and
bundle notifications hide the view before re-reading; sync results re-read in place;
a failed read keeps the last view only for the same owner + session. The service
returns no tasks or activity unless the session is unlocked before and after the reads.
Days outside the window are laid out empty. Day routes come
from `TrackRecorder.linesForDay` (one line per shift, owner-only).

## UI

- Tab `calendar` (Mi día, Mapa, Calendario, Ayuda; Back from any tab returns to Mi día).
- `P33Screen`: one `AppFlatList` whose header is `CalendarHeader` (notices, `MonthNav`,
  `MonthGrid`, `CalendarLegend`, the selected day and `DayRouteAction`); rows are
  `CalendarTaskRow` (tasks first; only today's open like P9) and `CalendarItemRow`
  (activity newest first; voided struck through; rejected/error/in review link to P28).
- Grid cells are explicit variants (`DayCell`, `OutsideDayCell`, spacer) built by the pure
  `calendar-cells.ts`; markers are shapes (dot = activity, clock ring = pending) explained by the
  legend, and each cell's spoken label carries the date and counts. Cells are at least 48 dp.
- Status pills come from the shared table `ui/status-presentation.ts` (D4), also used by P28
  and P29. D2: accepted decisions say "Aceptado".
- History unavailable: P29's notice with a link to P28; the day never says "Sin actividad".
- `P33bScreen`: full-screen `MapView` with the day's `lines` and worked points, no ScrollView.
- `use-calendar.ts` re-reads on foreground and when the organization's date changes.
- No design board exists for P33: visuals follow S13 (P28/P29 cards and pills) and S05 (P9/P10).

Tests: `calendar-domain.test.ts`, `calendar-store.test.ts`, `calendar-reads.test.ts`,
`calendar-ui.test.ts`, `track-day-lines.test.ts`, `task-week.test.ts`.

## Worked day map (#385)

`CalendarService` retains P29's already scoped original point facts in `workedEntries`.
`calendar-map-points.ts` selects the original capture's organization-local date,
keeps the latest capture for each point/action pair and uses the shared map status/action
presentation. Authored voids hide their original marker while they are not rejected;
an office void verdict also hides its original capture. A unique actual weekly task
match supplies the due date; unavailable or ambiguous metadata stays unavailable.
The history read never uses event GPS as a sampling-point location, never joins by
display code, and never grants capture authority.

`use-calendar-map.ts` reuses `CalendarReads` and P33's subscriptions, including the
same local database notifications as Mi ruta. Selection is bound to owner/session
and date. Track read/result keys also include the owner/session, so an old owner's
cached line is hidden before a new asynchronous read finishes. The map card is
read-only on P33b, and the shared map's next-point control
allows selecting without a map gesture. A worked day opens its map even if it has
no track line. Outside the 30-day window, P33b says the phone does not retain the
day; an empty retained day and unavailable scoped history have separate notices.

`calendar-map.test.ts` covers local-day grouping, multiple actions at one point,
final status/void handling, unique due matching and real SQLite scope fences.
`calendar-map-ui.test.ts` covers the four view states and shared map/card callbacks
in es-MX/en, light/dark, at 130% host text settings. `calendar-map-owner-lines.test.ts`
uses deferred reads with the actual hook to guard owner/session replacement.
Native MapLibre rendering,
TalkBack and physical phone layout still require device validation.

Distance reads a fresh cached position only after foreground permission is already
granted. Opening P33b never starts the day GPS source for distance or prompts for
permission. Missing capture results remain explicitly unavailable, separate from status.

## Map presentation (#395)

The shared map now uses the S05 summary/segmented language, client-side status
chips and a persistent peek/half/full sheet with pinned actions. Status pins and
patterned overview dots retain the #385 vocabulary; #388 timing and capture-start
authority remain unchanged. See [map presentation](../../maps/README.md) for the
interaction contract, deterministic tests and native validation limits.
