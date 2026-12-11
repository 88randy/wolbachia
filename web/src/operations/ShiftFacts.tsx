import { useTranslation } from "react-i18next";
import { FactList } from "../components/kit/FactList";
import { Section } from "../components/kit/Section";
import { useLanguage } from "../i18n/use-language";
import { useCouriers } from "../scheduling/use-directories";
import { buildShiftSummaryFacts } from "./shift-summary-facts";
import type { ShiftDetail } from "./shift-validation";

/** The facts of the shift on the right rail: only what the API returns today. */
export function ShiftFacts({ shift }: { shift: ShiftDetail }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const courierName = useCouriers([]).nameOf(shift.courier);
  const rows = buildShiftSummaryFacts(shift, {
    language,
    unavailable: t("shift.field.unavailable"),
    courierName,
  });
  return (
    <Section title={t("shift.page.summary")}>
      <FactList facts={rows.map(([key, value]) => ({ id: key, label: t(key), value }))} />
    </Section>
  );
}
