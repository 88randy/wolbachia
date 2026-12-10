import { useCallback } from "react";
import { useLanguage } from "../i18n/use-language";
import { useOrganizationTimeZone } from "./use-time-zone";
import { formatCalendarDate, formatCalendarRange, formatDate } from "./format-date";
import { formatMoney, formatNumber } from "./format-number";

/** `format(iso)`: a moment as a date, in the organization's time zone and the interface language. */
export function useFormatDate(): (iso: string) => string {
  const { language } = useLanguage();
  const timeZone = useOrganizationTimeZone();
  return useCallback((iso) => formatDate(iso, language, timeZone), [language, timeZone]);
}

/** `format("2026-11-10")`: a calendar date of the organization, in the interface language. */
export function useFormatCalendarDate(): (isoDate: string) => string {
  const { language } = useLanguage();
  return useCallback((isoDate) => formatCalendarDate(isoDate, language), [language]);
}

/** `format("2026-11-01", "2026-11-30")`: a compact calendar range ("1–30 nov 2026"). */
export function useFormatCalendarRange(): (fromDate: string, toDate: string) => string {
  const { language } = useLanguage();
  return useCallback(
    (fromDate, toDate) => formatCalendarRange(fromDate, toDate, language),
    [language],
  );
}

/** `format(7.5)`: a number in the interface language. */
export function useFormatNumber(): (value: number) => string {
  const { language } = useLanguage();
  return useCallback((value) => formatNumber(value, language), [language]);
}

/** `format("25.00", "MXN")`: an amount in the currency it was recorded in, in the interface language. */
export function useFormatMoney(): (amount: string | number, currency: string) => string {
  const { language } = useLanguage();
  return useCallback((amount, currency) => formatMoney(amount, currency, language), [language]);
}
