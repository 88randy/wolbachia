import { useTranslation } from "react-i18next";
import { useFormatDate } from "../format/use-formatters";
import type { RuleParameter } from "./rules-query";
export function NewVersionIntro({ parameter }: { parameter: RuleParameter }) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  return (
    <>
      {t("rules.form.hint")}
      {parameter.next_change_at !== null &&
        ` ${t("rules.form.scheduledNote", { date: formatDate(parameter.next_change_at) })}`}
    </>
  );
}
