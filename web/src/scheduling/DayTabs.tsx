import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { useLanguage } from "../i18n/use-language";
import type { Plan } from "./use-plan";

const LOCALE: Record<string, string> = { "es-MX": "es-MX", en: "en-US" };

function dayName(iso: string, language: string): string {
  return new Intl.DateTimeFormat(LOCALE[language] ?? "es-MX", {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T12:00:00Z`));
}

const TAB =
  "inline-flex h-8 items-center rounded-md px-3 text-label font-medium whitespace-nowrap text-ink-2 hover:text-ink";
const ON = "bg-surface font-semibold text-ink shadow-xs";

/** W26 day quick tabs in the toolbar row: the chosen day lives in `?day=` (the matrix still works). */
export function DayTabs({ plan }: { plan: Pick<Plan, "days" | "day" | "today"> }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  return (
    <nav
      aria-label={t("scheduling.plan.dayTabs")}
      className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-line bg-surface-muted p-0.5"
    >
      {plan.days.map((date) => (
        <Link
          key={date}
          to="."
          search={(previous) => ({ ...previous, day: date, page: undefined })}
          aria-current={date === plan.day ? "date" : undefined}
          className={cn(TAB, date === plan.day && ON)}
        >
          {dayName(date, language)}
          {date === plan.today && <span className="sr-only"> · {t("scheduling.plan.today")}</span>}
        </Link>
      ))}
    </nav>
  );
}
