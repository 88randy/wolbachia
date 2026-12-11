# holidays

Holiday calendars and business-day arithmetic (#462 S5, ADR 230).

## Model

`HolidayCalendarVersion` is insert-only (model guard plus a database trigger). One row is one
revision of the holidays of a `year`, for either:

- a `country` (`organization` null): the national set, kept by platform admins;
- an `organization` (`country` blank): its local overlay, kept by its admins.

The highest `revision` per scope and year is in force from its `created_at`. A correction is a
new revision of the whole year with its author; nothing is deleted. `dates` is a list of
`{date, name_key, name}`: `name_key` is an i18n key `holidays.name.<camelCase>` (seeded sets),
`name` is free text an admin typed (local days). `expected_revision` is a compare-and-set; a stale
or concurrent save answers `409 holiday_calendar_conflict`.

## Service

```python
from holidays import business_days

business_days.add(organization, day, 20)  # the date 20 business days after `day`
```

Saturdays, Sundays, the country set of the organization's `country` and the organization overlay
are skipped. `day` itself never counts. A traversed year without a country set raises
`HolidayCalendarMissingError` (`409 holiday_calendar_missing`, `blocked_by[0].params.year`,
`.year` on the exception): a deadline is never guessed. An overlay is optional; it adds days and, with `removed: true` entries (#120), takes days of the country set off that organization. A country without a set starts empty: the organization's own revision of the year (even empty) makes the year usable.

## API

| Route | Permission | Notes |
| --- | --- | --- |
| `GET /api/v1/holiday-calendars/` | `organization.read` | `{country, national[], local[]}`, in-force revision per year |
| `POST /api/v1/holiday-calendars/` | `organization.update` | `{year, expected_revision, dates[]}`: new overlay revision |
| `GET /api/v1/business-days/?from=&add=` | `organization.read` | `{from, add, date}`; `add` 0–366. A read-only helper: the server never trusts a client date |
| `GET /api/v1/platform/holiday-calendars/?country=` | platform admin | in-force revision per country and year |
| `POST /api/v1/platform/holiday-calendars/` | platform admin | `{country, year, expected_revision, dates[]}` |

Validation (`400 validation_error`): dates outside `year` (`holiday_date_outside_year`),
repeated dates (`holiday_date_duplicate`), an entry without `name_key` or `name` (`required`),
at most 60 entries, years 2000–2100.

## Seed (MX 2026–2028)

Migration `0002` seeds revision 1 of MX for 2026, 2027 and 2028: the mandatory rest days of Ley
Federal del Trabajo art. 74. **[ASSUMPTION]** entered as data for the owner to review; it is not
a legal determination. Rule-based days are computed per year (first Monday of February, third
Monday of March, third Monday of November; October 1 every six years from 2024). Fraction IX
(election days) is not seeded.

New years are added by a platform admin from the web (W77, `/platform/holiday-calendars`, "Nuevo
año") or `POST /api/v1/platform/holiday-calendars/`. Add the next year before December: the ARCO
deadline of a late-December request already reaches into it.
