import { useTranslation } from "react-i18next";
import { AreaHomeView } from "../area-home/AreaHomeView";
import { shortcut } from "../area-home/shortcut";
import { useShortcuts } from "../area-home/use-area-home";
import { useHomeModel } from "../home/use-home-model";
import {
  ENTOMOLOGY_READ,
  LARVAL_READ,
  OPERATIONS_READ,
  SNAPSHOT_READ,
  WOLBACHIA_READ,
} from "./permissions";
import { useDashboardsHome } from "./use-dashboards-home";

/** One row per dashboard the user may read (prevalence also needs `sample.read`, checked by its route). */
const SHORTCUTS = [
  shortcut(
    "operations",
    [OPERATIONS_READ],
    [
      "/dashboards/operations",
      "analytics.dashboards.operations.title",
      "analytics.dashboards.operations.description",
    ],
  ),
  shortcut(
    "entomology",
    [ENTOMOLOGY_READ],
    [
      "/dashboards/entomology",
      "analytics.dashboards.entomology.title",
      "analytics.dashboards.entomology.description",
    ],
  ),
  shortcut(
    "prevalence",
    [WOLBACHIA_READ],
    [
      "/dashboards/prevalence",
      "analytics.dashboards.prevalence.title",
      "analytics.dashboards.prevalence.description",
    ],
  ),
  shortcut(
    "larval",
    [LARVAL_READ],
    ["/dashboards/larval", "larval.dashboard.title", "larval.dashboard.description"],
  ),
  shortcut(
    "snapshots",
    [SNAPSHOT_READ],
    ["/dashboards/snapshots", "snapshots.list.title", "snapshots.list.description"],
  ),
  shortcut(
    "comparison",
    [OPERATIONS_READ, WOLBACHIA_READ, ENTOMOLOGY_READ],
    ["/dashboards/comparison", "comparison.title", "comparison.hub"],
  ),
];

/**
 * Dashboards home (issue 450): the headline figures of each dashboard as the strip, the open
 * critical and overdue records (`GET /home/summary/`) as alerts, and the dashboards as shortcuts.
 */
export function DashboardsHome() {
  const { t } = useTranslation();
  const stages = useDashboardsHome();
  const alerts = useHomeModel();
  const shortcuts = useShortcuts(SHORTCUTS);
  return (
    <AreaHomeView
      title={t("shell.nav.dashboards")}
      description={t("analytics.dashboards.hubDescription")}
      stripLabel={t("hub.dashHome.strip")}
      stages={stages}
      inbox={alerts.inbox(t("hub.dashHome.alerts"))}
      shortcuts={shortcuts}
    />
  );
}
