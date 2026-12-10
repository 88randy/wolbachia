import { useTranslation } from "react-i18next";
import { TextField } from "../../forms/TextField";
import { useProblemText } from "./use-problem-text";
import type { PortalForm } from "./use-portal-form";

/** Weeks of the releases chart; empty means every week. */
export function PortalTrendsWeeks({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  const say = useProblemText();
  return (
    <div className="max-w-xs">
      <TextField
        id="portal-trends-weeks"
        label={t("regulatory.portal.trendsWeeks")}
        hint={t("regulatory.portal.trendsWeeksHint")}
        error={say(form.problems.trends_weeks)}
        type="number"
        inputMode="numeric"
        min={1}
        value={form.draft.trendsWeeks}
        onChange={(event) => {
          form.patch({ trendsWeeks: event.target.value });
        }}
      />
    </div>
  );
}
