import { useTranslation } from "react-i18next";
import { FactList } from "../components/kit/FactList";
import { Section } from "../components/kit/Section";
import { useFormatDateTime } from "../format/use-format-date-time";
import { EntityName } from "../lookups/EntityName";
import type { MotorcycleDetail } from "./fleet-query";
import { MotorcycleMetricsSummary } from "./MotorcycleMetricsSummary";
import { useVoidItems } from "./MotorcycleVoidSummary";
import { useFleetAuthor } from "./use-fleet-author";

/** Rail: who the motorcycle is (and, when voided, the void facts). */
export function MotorcycleIdentity({ motorcycle }: { motorcycle: MotorcycleDetail }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const author = useFleetAuthor();
  const voided = useVoidItems(motorcycle);
  const plate = motorcycle.plate || t("fleet.summary.unknown");
  const center = <EntityName kind="center" id={motorcycle.center} />;
  return (
    <Section title={t("fleet.summary.identity")}>
      <FactList
        facts={[
          { id: "plate", label: t("fleet.column.plate"), value: plate },
          { id: "center", label: t("geography.field.center"), value: center },
          {
            id: "created",
            label: t("fleet.summary.createdAt"),
            value: format(motorcycle.created_at),
          },
          {
            id: "author",
            label: t("fleet.summary.createdBy"),
            value: author(motorcycle.created_by),
          },
          ...voided,
        ]}
      />
    </Section>
  );
}

/** Summary tab: mileage and service, each value linked to the record it comes from. */
export function MotorcycleSummary({ motorcycle }: { motorcycle: MotorcycleDetail }) {
  const { t } = useTranslation();
  return (
    <Section title={t("fleet.summary.metrics")}>
      <MotorcycleMetricsSummary motorcycle={motorcycle} />
    </Section>
  );
}
