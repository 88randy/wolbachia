---
id: 233
status: "Accepted (#462)"
owner: "PYROBYTE"
---
Locales and countries are data (#462 S6): the locale registry is one line per locale in `packages/i18n/src/index.ts` (tag -> catalog folder) and the country list is the IANA tzdb `iso3166.tab` (all 249 ISO 3166-1 alpha-2 codes) with country -> zones from `zone1970.tab`, both public domain, committed verbatim in `packages/i18n/data/` (release 2026f, README cites source and date). `npm run generate` writes `src/regions.generated.ts` (web, subpath `@wolbachia/i18n/regions`, kept out of the phone bundle) and `backend/organizations/data/{countries,locales}.json`, because the backend image only sees `backend/`; `test/registries.test.ts` fails when a copy is stale or a catalog folder is unregistered. The backend refuses unassigned codes (`invalid_country`, e.g. `XX`) and unregistered languages; web names countries and languages with `Intl.DisplayNames`, so a new locale or country needs no catalog key. The fallback zone before an organization is known is UTC in web and phone, never a city.
