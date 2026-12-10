# Region data (#462 S6)

Verbatim copies of two files of the IANA time zone database (tzdb). Do not edit them by hand.

| File | What | Licence |
| --- | --- | --- |
| `iso3166.tab` | ISO 3166-1 alpha-2 codes (all 249 officially assigned codes) with English names | Public domain (file header) |
| `zone1970.tab` | Country codes -> IANA time zones | Public domain (file header) |

- Source: IANA tz database release **2026f** (https://www.iana.org/time-zones), taken on 2026-12-10 from the
  `tzdata` Python package 2026.6 (`tzdata/zoneinfo/`), which redistributes the IANA files unchanged.
  `iso3166.tab` states its codes are current as of ISO/TC 46 N1127 (2024-02-29).
- Names in `iso3166.tab` are not used: clients name countries with `Intl.DisplayNames`.
- `BV` and `HM` have no time zone in `zone1970.tab` (uninhabited), so the wizard offers none for them.

## Update

1. Copy the two files from a newer tzdb release over these ones and update the release and date above.
2. `npm run generate` in `packages/i18n` rewrites `src/regions.generated.ts` (web) and
   `backend/organizations/data/countries.json` + `locales.json` (backend validation); then run Prettier on the
   `.ts` file.
3. `npm test` (`test/registries.test.ts`) fails while any generated copy is stale.
