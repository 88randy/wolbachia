import type { MessageKey } from "@wolbachia/i18n";

const KILOMETER_FROM_METERS = 1000;
const WHOLE_KILOMETERS_FROM = 100;

/** Field distances: whole meters, tenths of a kilometer, then grouped whole kilometers. */
export function formatDistanceValue(
  meters: number,
  locale: string,
): { readonly unit: "meters" | "km"; readonly value: string } {
  const wholeMeters = Math.round(meters);
  if (wholeMeters < KILOMETER_FROM_METERS)
    return { unit: "meters", value: new Intl.NumberFormat(locale).format(wholeMeters) };
  const kilometers = meters / KILOMETER_FROM_METERS;
  const km = new Intl.NumberFormat(locale, {
    maximumFractionDigits: kilometers < WHOLE_KILOMETERS_FROM ? 1 : 0,
  }).format(kilometers);
  return { unit: "km", value: km };
}

export function distanceMessage(
  meters: number,
  locale: string,
): { readonly key: MessageKey; readonly params: Readonly<Record<string, string>> } {
  const { unit, value } = formatDistanceValue(meters, locale);
  return {
    key: unit === "meters" ? "field.day.distance" : "field.day.distanceKm",
    params: { [unit]: value },
  };
}
