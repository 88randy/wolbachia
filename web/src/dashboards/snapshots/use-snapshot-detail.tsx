import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import type { Fact } from "../../components/kit/FactList";
import { StatusBadge } from "../../components/kit/StatusBadge";
import {
  useFormatCalendarRange,
  useFormatDate,
  useFormatNumber,
} from "../../format/use-formatters";
import type { LabDetailSource } from "../../lab/lab-detail";
import { EntityName } from "../../lookups/EntityName";
import { EmptyValue } from "../../ui/EmptyValue";
import { SnapshotArea } from "./SnapshotArea";
import { SnapshotMetricName } from "./SnapshotMetricName";
import { SnapshotValue } from "./SnapshotValue";
import {
  excludedTotal,
  snapshotReasonKey,
  sourceLink,
  weekDates,
  weekLabel,
} from "./snapshot-display";
import type { MetricSnapshot } from "./snapshot-query";

function SourcesLink({ snapshot, label }: { snapshot: MetricSnapshot; label: string }) {
  const target = sourceLink(snapshot);
  if (target === undefined) return <>{label}</>;
  return (
    <Link {...target} className="text-action underline">
      {label}
    </Link>
  );
}

function useCountFacts(snapshot: MetricSnapshot): Fact[] {
  const { t } = useTranslation();
  const format = useFormatNumber();
  const excluded = excludedTotal(snapshot.exclusions);
  const count = (value: number) => <SourcesLink snapshot={snapshot} label={format(value)} />;
  return [
    {
      id: "numerator",
      label: t("snapshots.quickView.numerator"),
      value: count(snapshot.numerator),
    },
    {
      id: "denominator",
      label: t("snapshots.quickView.denominator"),
      value: count(snapshot.denominator),
    },
    ...(excluded === null
      ? []
      : [{ id: "excluded", label: t("snapshots.quickView.excluded"), value: format(excluded) }]),
  ];
}

function useFigureFacts(snapshot: MetricSnapshot): Fact[] {
  const { t } = useTranslation();
  const reason: Fact[] =
    snapshot.value === null
      ? [
          {
            id: "reason",
            label: t("snapshots.quickView.reason"),
            value: t(snapshotReasonKey(snapshot.reason)),
          },
        ]
      : [];
  return [
    {
      id: "metric",
      label: t("snapshots.column.metric"),
      value: <SnapshotMetricName metric={snapshot.metric} />,
    },
    {
      id: "value",
      label: t("snapshots.column.value"),
      value: <SnapshotValue snapshot={snapshot} />,
    },
    ...reason,
    ...useCountFacts(snapshot),
  ];
}

function useProvenanceFacts(snapshot: MetricSnapshot): Fact[] {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const formatRange = useFormatCalendarRange();
  const dates = weekDates(snapshot);
  return [
    {
      id: "week",
      label: t("snapshots.column.week"),
      value: dates === null ? weekLabel(snapshot) : formatRange(dates.from, dates.to),
    },
    { id: "area", label: t("snapshots.column.area"), value: <SnapshotArea snapshot={snapshot} /> },
    {
      id: "protocol",
      label: t("snapshots.quickView.protocol"),
      value: snapshot.protocol_version === "" ? <EmptyValue /> : snapshot.protocol_version,
    },
    { id: "cutoff", label: t("snapshots.quickView.cutoff"), value: formatDate(snapshot.cutoff) },
    {
      id: "frozenBy",
      label: t("snapshots.quickView.frozenBy"),
      value: <EntityName kind="user" id={snapshot.created_by} />,
    },
  ];
}

function SnapshotFacts({ snapshot }: { snapshot: MetricSnapshot }) {
  const { t } = useTranslation();
  return (
    <>
      <FactList facts={[...useFigureFacts(snapshot), ...useProvenanceFacts(snapshot)]} />
      <p className="m-0 text-label text-ink-2">{t("snapshots.quickView.sourcesNote")}</p>
    </>
  );
}

/** W80 quick view: every stored field of the figure, with its counts linked to their records. */
export function useSnapshotDetail(): LabDetailSource<MetricSnapshot> {
  const { t } = useTranslation();
  return {
    kind: t("snapshots.quickView.kind"),
    codeOf: (row) => row.id,
    of: (row) => ({
      title: weekLabel(row),
      description: `${t("snapshots.column.revision")} ${String(row.revision)}`,
      status: <StatusBadge domain="metricSnapshot" state={row.partial ? "partial" : "complete"} />,
      content: <SnapshotFacts snapshot={row} />,
    }),
  };
}
