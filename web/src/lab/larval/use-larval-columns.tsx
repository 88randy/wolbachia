import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { usePeek } from "../../components/kit/use-peek";
import { useCenterColumns } from "../../data-table/center-column";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatCalendarDate, useFormatNumber } from "../../format/use-formatters";
import { useLabScope } from "../use-lab-scope";
import { LarvalMetricValue } from "./LarvalMetricValue";
import {
  LARVAL_METRICS,
  METRIC_LABELS,
  larvalModuleOptions,
  speciesLabelKey,
} from "./larval-query";
import type { LarvalMetric, LarvalSurvey } from "./larval-query";

type Column = DataTableColumn<LarvalSurvey>;

/** The folio opens the survey's quick view (a survey has no page of its own). */
function CodeLink({ code }: { code: string }) {
  const peek = usePeek();
  return (
    <Link
      {...peek.linkFor(code)}
      className="font-mono font-semibold whitespace-nowrap text-action hover:underline"
    >
      {code}
    </Link>
  );
}

function Species({ code }: { code: string }) {
  const { t } = useTranslation();
  const key = speciesLabelKey(code);
  return <span className="whitespace-nowrap">{key === undefined ? code : t(key)}</span>;
}

function MetricCell({ survey, metric }: { survey: LarvalSurvey; metric: LarvalMetric }) {
  const calculation = survey.calculations.find((candidate) => candidate.metric === metric);
  if (calculation === undefined) return <LarvalMetricValue value={null} unit="" reason={null} />;
  return (
    <LarvalMetricValue
      value={calculation.value}
      unit={calculation.unit}
      reason={calculation.reason ?? null}
    />
  );
}

const metricColumns = (adopted: readonly string[]): Column[] =>
  LARVAL_METRICS.filter((metric) => adopted.includes(metric)).map((metric) => ({
    id: metric,
    headerKey: METRIC_LABELS[metric],
    align: "end",
    cell: (survey) => <MetricCell survey={survey} metric={metric} />,
  }));

/** Raw counts beyond the houses inspected live in the quick view, so the list fits 1024 px. */
function useHousesColumn(): Column {
  const formatNumber = useFormatNumber();
  return {
    id: "houses_inspected",
    headerKey: "larval.column.housesInspected",
    align: "end",
    cell: (r) => formatNumber(r.houses_inspected),
  };
}

function useWhatColumns(): Column[] {
  const formatDate = useFormatCalendarDate();
  return [
    {
      id: "surveyed_on",
      headerKey: "larval.column.date",
      cell: (r) => <span className="whitespace-nowrap">{formatDate(r.surveyed_on)}</span>,
    },
    { id: "code", headerKey: "larval.column.code", cell: (r) => <CodeLink code={r.code} /> },
    {
      id: "species",
      headerKey: "larval.column.species",
      cell: (r) => <Species code={r.species} />,
    },
  ];
}

const STATUS: Column = {
  id: "status",
  headerKey: "larval.column.status",
  cell: (r) => <StatusBadge domain="larvalSurvey" state={r.is_voided ? "voided" : "active"} />,
};

/**
 * Columns of W42: what, the houses inspected, only the indices the organization adopted (none
 * until the module setting is known, so an unadopted index never shows a number), state.
 */
export function useLarvalColumns(): readonly Column[] {
  const adopted = useQuery(larvalModuleOptions(useLabScope())).data?.adopted_metrics ?? [];
  const columns = [...useWhatColumns(), useHousesColumn(), ...metricColumns(adopted), STATUS];
  return useCenterColumns(columns, (r) => r.center_id, { after: "code" });
}
