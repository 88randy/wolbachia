import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { TextField } from "../forms/TextField";
import { Button } from "../ui/Button";
import { W53_WEEK_PATTERN } from "./w53-state";

interface W53WeekFilterProps {
  week: string;
  onChange: (week: string) => void;
}

function submitWeek(event: SubmitEvent<HTMLFormElement>, onChange: (week: string) => void) {
  event.preventDefault();
  const next = new FormData(event.currentTarget).get("week");
  if (typeof next === "string") onChange(next);
}

export function W53WeekFilter({ week, onChange }: W53WeekFilterProps) {
  const { t } = useTranslation();
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    submitWeek(event, onChange);
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <TextField
        key={week}
        id="w53-week"
        name="week"
        label={t("analytics.w53.week")}
        hint={t("analytics.w53.weekHint")}
        defaultValue={week}
        pattern={W53_WEEK_PATTERN}
        required
        autoComplete="off"
      />
      <Button type="submit" variant="secondary">
        {t("analytics.w53.applyWeek")}
      </Button>
    </form>
  );
}
