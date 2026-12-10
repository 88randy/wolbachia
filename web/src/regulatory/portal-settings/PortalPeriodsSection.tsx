import { useTranslation } from "react-i18next";
import { FormSection } from "../../components/kit/FormSection";
import { PortalPeriodFields } from "./PortalPeriodFields";
import { PortalTrendsWeeks } from "./PortalTrendsWeeks";
import { useProblemText } from "./use-problem-text";
import type { PortalForm } from "./use-portal-form";

/** The period of one figure family: home totals or the coverage map. */
function FigurePeriod({ form, figure }: { form: PortalForm; figure: "totals" | "coverage" }) {
  const { t } = useTranslation();
  const say = useProblemText();
  const period = form.draft[figure];
  return (
    <PortalPeriodFields
      id={`portal-${figure}`}
      label={t(`regulatory.portal.${figure}Period`)}
      period={period}
      onChange={(change) => {
        form.patch({ [figure]: { ...period, ...change } });
      }}
      periodError={say(form.problems[`${figure}_period`])}
      weeksError={say(form.problems[`${figure}_weeks`])}
    />
  );
}

/** The window each figure covers: totals, the weekly chart and the coverage map. */
export function PortalPeriodsSection({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  return (
    <FormSection
      title={t("regulatory.portal.periods.title")}
      description={t("regulatory.portal.periods.description")}
    >
      <div className="flex flex-col gap-5">
        <FigurePeriod form={form} figure="totals" />
        <PortalTrendsWeeks form={form} />
        <FigurePeriod form={form} figure="coverage" />
      </div>
    </FormSection>
  );
}
