import { COUNTRY_ZONES } from "@wolbachia/i18n/regions";

/** Every ISO 3166-1 alpha-2 code (IANA `iso3166.tab`, see `packages/i18n/data/README.md`). */
export const COUNTRIES: readonly string[] = Object.keys(COUNTRY_ZONES);

const CITY_NAMES: Readonly<Record<string, string>> = {
  "America/Mexico_City": "Ciudad de México",
  "America/Merida": "Mérida",
  "America/Cancun": "Cancún",
  "America/Bahia_Banderas": "Bahía de Banderas",
  "America/Ciudad_Juarez": "Ciudad Juárez",
  "America/Sao_Paulo": "São Paulo",
  "America/Bogota": "Bogotá",
};

/** The runtime can format the zone (`Intl.supportedValuesOf` is not used: Chrome lists legacy aliases). */
function isSupported(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The country's IANA zones (`zone1970.tab` order, most populous first); none for BV and HM. */
export function zonesOf(country: string): readonly string[] {
  return (COUNTRY_ZONES[country] ?? []).filter(isSupported);
}

export function defaultTimezone(country: string): string {
  return zonesOf(country)[0] ?? "";
}

function offsetOf(zone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      timeZoneName: "shortOffset",
    }).formatToParts(new Date());
    return parts.find((part) => part.type === "timeZoneName")?.value.replace("GMT", "UTC") ?? "";
  } catch {
    return "";
  }
}

/** "Mérida (UTC-6)": a city name and its current offset, never the raw IANA name. */
export function zoneLabel(zone: string): string {
  const city = CITY_NAMES[zone] ?? (zone.split("/").pop() ?? zone).replace(/_/g, " ");
  const offset = offsetOf(zone);
  return offset ? `${city} (${offset})` : city;
}
