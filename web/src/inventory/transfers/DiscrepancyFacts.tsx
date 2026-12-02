import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import type { Discrepancy } from "./discrepancy-query";
import { DiscrepancyLines } from "./DiscrepancyLines";
import { DiscrepancyHolds } from "./DiscrepancyHolds";

/** The lines that differ and the stock they hold (the shipment is in the subtitle). */
export function DiscrepancyFacts({ record }: { record: Discrepancy }) {
  const { t } = useTranslation();
  return (
    <Section title={t("discrepancies.page.title")}>
      <div className="flex flex-col gap-4">
        <DiscrepancyLines record={record} />
        <DiscrepancyHolds record={record} />
      </div>
    </Section>
  );
}
