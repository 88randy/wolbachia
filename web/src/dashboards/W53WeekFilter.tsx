import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useW53Week } from "./use-w53-week";
import { W53WeekStep } from "./W53WeekStep";

interface W53WeekFilterProps {
  week: string;
  onChange: (week: string) => void;
}

export function W53WeekFilter({ week, onChange }: W53WeekFilterProps) {
  const { t } = useTranslation();
  const { range, dateRange } = useW53Week(week);
  return (
    <div
      role="group"
      aria-label={t("analytics.w53.week")}
      className="flex min-h-9 flex-wrap items-center gap-3"
    >
      <W53WeekStep
        label={t("analytics.w53.previousWeek")}
        week={range?.previous}
        onChange={onChange}
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
      </W53WeekStep>
      <span aria-live="polite" className="flex flex-col text-caption text-ink-2">
        <span className="font-mono font-medium tabular-nums text-ink">{week}</span>
        <span>{dateRange}</span>
      </span>
      <W53WeekStep label={t("analytics.w53.nextWeek")} week={range?.next} onChange={onChange}>
        <ChevronRight aria-hidden="true" className="size-4" />
      </W53WeekStep>
    </div>
  );
}
