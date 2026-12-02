import { useMemo } from "react";
import { useLanguage } from "../../i18n/use-language";
import type { Figure } from "./figure-query";

const DIGITS: Readonly<Record<string, number>> = { percent: 1, litres_per_km: 4 };

/** API values are only formatted, never recalculated; `null` is "no value", never zero. */
export function useFigureFormat() {
  const { language } = useLanguage();
  return useMemo(() => {
    const number = (value: number | null, digits = 0) =>
      value === null
        ? "—"
        : new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(value);
    const value = (figure: Pick<Figure, "value" | "unit">) => {
      const text = number(figure.value, DIGITS[figure.unit] ?? 0);
      if (figure.value === null) return text;
      return figure.unit === "percent" ? `${text} %` : text;
    };
    /** Signed change: the sign is written, so direction never depends on color. */
    const signed = (delta: number, unit: string) => {
      const text = number(Math.abs(delta), DIGITS[unit] ?? 0);
      return delta < 0 ? `−${text}` : delta > 0 ? `+${text}` : text;
    };
    return { number, value, signed };
  }, [language]);
}
