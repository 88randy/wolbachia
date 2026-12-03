import { useTranslation } from "react-i18next";
import type { MotorcycleDetail } from "./fleet-query";
import { useFormatCalendarDate, useFormatNumber } from "../format/use-formatters";
import { FleetSourceLink } from "./FleetSourceLink";
import { FleetFactList } from "./FleetFactList";
import type { FleetFact } from "./FleetFactList";
type MetricsProps = { motorcycle: MotorcycleDetail };
function EfficiencyFact({ motorcycle }: MetricsProps) {
  const { t } = useTranslation();
  const metrics = motorcycle.metrics;
  if (metrics.latest_efficiency === null || !["ok", "review"].includes(metrics.efficiency_status))
    return <>{t("fleet.gap.insufficient")}</>;
  return (
    <FleetSourceLink code={motorcycle.code} target={{ tab: "fuel" }}>
      {t("fleet.efficiency.value", { value: Number(metrics.latest_efficiency).toFixed(2) })}
    </FleetSourceLink>
  );
}
function ServiceReference({ motorcycle }: MetricsProps) {
  const { t } = useTranslation();
  const source = motorcycle.metrics.last_service;
  if (!source) return <>{t("fleet.summary.unknown")}</>;
  // Services have no human code: the link names the action, not the internal id.
  return (
    <FleetSourceLink code={motorcycle.code} target={{ tab: "services", id: source }}>
      {t("fleet.summary.openService")}
    </FleetSourceLink>
  );
}
function useMetricNumbers(motorcycle: MotorcycleDetail): FleetFact[] {
  const { t } = useTranslation();
  const date = useFormatCalendarDate();
  const number = useFormatNumber();
  const metrics = motorcycle.metrics;
  const unknown = t("fleet.summary.unknown");
  const orUnknown = <T,>(value: T | null, format: (value: T) => string) =>
    value === null ? unknown : format(value);
  return [
    ["fleet.summary.odometer", orUnknown(metrics.latest_odometer, number)],
    ["fleet.summary.nextKm", orUnknown(metrics.next_service_due_km, number)],
    ["fleet.summary.nextDate", orUnknown(metrics.next_service_due_date, date)],
  ];
}
export function MotorcycleMetricsSummary(props: MetricsProps) {
  return (
    <FleetFactList
      facts={[
        ...useMetricNumbers(props.motorcycle),
        ["fleet.summary.lastService", <ServiceReference key="service" {...props} />],
        ["fleet.summary.efficiency", <EfficiencyFact key="efficiency" {...props} />],
      ]}
    />
  );
}
