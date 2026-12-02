import { useTranslation } from "react-i18next";
import { useFormatDate } from "../format/use-formatters";
import type { RuleParameter } from "./rules-query";
/** The footer status line of the new-version form: what a version does, and a pending change. */
export function NewVersionIntro({ parameter }: { parameter: RuleParameter }) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  return (
    <>
      <span>{t("rules.form.hint")}</span>
      {parameter.next_change_at !== null && (
        <span className="block">
          {t("rules.form.scheduledNote", { date: formatDate(parameter.next_change_at) })}
        </span>
      )}
    </>
  );
}
