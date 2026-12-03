import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import type { Discrepancy } from "./discrepancy-query";
import { DiscrepancyEvent } from "./DiscrepancyEvent";

export function DiscrepancyHistory({ record }: { record: Discrepancy }) {
  const { t } = useTranslation();
  return (
    <Section title={t("discrepancies.history.title")}>
      <div className="flex flex-col gap-4 text-label">
        {record.transfer.events.map((event) => (
          <DiscrepancyEvent key={event.id} event={event} lines={record.transfer.lines} />
        ))}
      </div>
    </Section>
  );
}
