import type { MessageKey } from "@wolbachia/i18n";
import type { CompareMetric } from "./figure-query";

export const METRIC_LABELS: Readonly<Record<CompareMetric, MessageKey>> = {
  prevalence: "figures.metric.prevalence",
  tasks_planned: "figures.metric.tasksPlanned",
  tasks_done: "figures.metric.tasksDone",
  coverage: "figures.metric.coverage",
  couriers_in_field: "figures.metric.couriersInField",
  incidents_open: "figures.metric.incidentsOpen",
  incidents_closed: "figures.metric.incidentsClosed",
  fuel_litres_per_km: "figures.metric.fuelLitresPerKm",
  supply: "figures.metric.supply",
  sync: "figures.metric.sync",
};
