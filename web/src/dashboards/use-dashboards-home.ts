import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import type { Stage } from "../components/kit/StatusStrip";
import { useOrganizationTimeZone } from "../format/use-time-zone";
import { useCan } from "../session/use-can";
import { useSessionIdentity } from "../session/use-session-identity";
import { localToday, readDashboardFilters } from "./dashboard-filters";
import type { Period } from "./dashboard-filters";
import { operationsOptions } from "./figures/figure-query";
import type { OperationsMetric } from "./figures/figure-query";
import { figureReasonKey } from "./figures/figure-reason";
import { FIGURES_PERIOD } from "./figures/use-figure-filters";
import { ENTOMOLOGY_READ, OPERATIONS_READ, WOLBACHIA_READ } from "./permissions";
import { prevalenceOptions } from "./prevalence/prevalence-query";
import { W54_PERIOD } from "./prevalence/use-w54-page";
import { useW53Home } from "./use-w53-home";

type Translate = (key: MessageKey, options?: Record<string, unknown>) => string;
type Target = Stage["link"];

/** A headline figure as the API sends it: a value, or `null` with a reason code. */
interface Headline {
  value: number | null;
  unit: string;
  reason?: string | null;
}

/** One decimal for percentages, as on the dashboards; the API value is never recalculated. */
const shown = (figure: Headline) =>
  figure.unit === "percent" && figure.value !== null
    ? Math.round(figure.value * 10) / 10
    : figure.value;

interface FigureStage {
  id: string;
  labelKey: MessageKey;
  unitKey: MessageKey;
  link: Target;
}

interface Source {
  query: Pick<UseQueryResult, "isError" | "refetch">;
  figure: Headline | undefined;
}

function figureStage(def: FigureStage, { query, figure }: Source, t: Translate): Stage {
  const value = figure ? shown(figure) : undefined;
  return {
    id: def.id,
    label: t(def.labelKey),
    unit: t(def.unitKey),
    link: def.link,
    value: value ?? undefined,
    unavailable: figure && value === null ? t(figureReasonKey(figure.reason ?? "")) : undefined,
    error: query.isError
      ? { label: t("kit.strip.retry"), onRetry: () => void query.refetch() }
      : undefined,
  };
}

const OPERATIONS: readonly (FigureStage & { metric: OperationsMetric })[] = [
  {
    id: "tasks",
    metric: "tasks_done",
    labelKey: "figures.metric.tasksDone",
    unitKey: "hub.dashHome.unitTasks",
    link: { to: "/dashboards/operations" },
  },
  {
    id: "coverage",
    metric: "coverage",
    labelKey: "figures.metric.coverage",
    unitKey: "hub.dashHome.unitPercent",
    link: { to: "/dashboards/operations" },
  },
];

const PREVALENCE: FigureStage = {
  id: "prevalence",
  labelKey: "figures.metric.prevalence",
  unitKey: "hub.dashHome.unitPercent",
  link: { to: "/dashboards/prevalence" },
};

/**
 * Dashboards home (issue 450): the headline figures of the existing dashboards, read with the
 * same query options (same cache) and each dashboard's own default period, so a figure is exactly
 * the one its dashboard opens with.
 */
export function useDashboardsHome(): Stage[] {
  const { t } = useTranslation();
  const can = useCan();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const today = localToday(useOrganizationTimeZone());
  const request = (period: Period) => ({ filters: readDashboardFilters({}, period), today });
  const canOperations = can(OPERATIONS_READ);
  const canPrevalence = can(WOLBACHIA_READ) && can("sample.read");
  const operations = useQuery({
    ...operationsOptions(client, identity, request(FIGURES_PERIOD)),
    enabled: identity.isSettled && canOperations,
  });
  const prevalence = useQuery({
    ...prevalenceOptions(client, identity, request(W54_PERIOD)),
    enabled: identity.isSettled && canPrevalence,
  });
  const entomology = useW53Home(can(ENTOMOLOGY_READ));
  return [
    ...(canOperations
      ? OPERATIONS.map((def) =>
          figureStage(def, { query: operations, figure: operations.data?.figures[def.metric] }, t),
        )
      : []),
    ...(entomology ? [entomology] : []),
    ...(canPrevalence
      ? [figureStage(PREVALENCE, { query: prevalence, figure: prevalence.data?.metric }, t)]
      : []),
  ];
}
