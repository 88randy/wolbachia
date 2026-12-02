import { useTranslation } from "react-i18next";
import { AreaHomeView } from "../area-home/AreaHomeView";
import { shortcut } from "../area-home/shortcut";
import { useShortcuts } from "../area-home/use-area-home";
import { useFormatCalendarDate } from "../format/use-formatters";
import { InlineNotice } from "../ui/InlineNotice";
import { STEP_TITLES, useSchedulingHome } from "./use-scheduling-home";
import { addDays, weekNumberOf } from "./week-dates";

const READ = ["schedule.read"];

/** The screens of the weekly cycle, in order. */
const SHORTCUTS = [
  shortcut("risk", READ, ["/quadrants/risk", "scheduling.risk.menu", "scheduling.step.risk.text"]),
  shortcut(
    "risk-import",
    ["risk_import.apply"],
    ["/quadrants/risk/import", "scheduling.import.title", "scheduling.step.risk.text"],
  ),
  shortcut("assignments", READ, [
    "/quadrants/assignments",
    "scheduling.assign.title",
    "scheduling.step.assign.text",
  ]),
  shortcut("schedule", READ, [
    "/quadrants/schedule",
    "scheduling.plan.menu",
    "scheduling.step.review.text",
  ]),
  shortcut(
    "interventions",
    ["intervention.read"],
    [
      "/scheduling/interventions",
      "scheduling.intervention.title",
      "scheduling.step.intervention.text",
    ],
  ),
];

/** What comes next this week, in one line (or who it waits for, or that all is done). */
function NextStep({ status }: { status: ReturnType<typeof useSchedulingHome>["status"] }) {
  const { t } = useTranslation();
  if (status.isLoading || status.isError) return null;
  if (status.next)
    return (
      <InlineNotice tone="info">
        <p>{t("scheduling.home.next", { step: t(STEP_TITLES[status.next.id]) })}</p>
      </InlineNotice>
    );
  return (
    <InlineNotice tone={status.isWaiting ? "info" : "success"}>
      <p>{t(status.isWaiting ? "scheduling.home.waiting" : "scheduling.home.allDone")}</p>
    </InlineNotice>
  );
}

/** Scheduling home (issue 450): the weekly cycle on the area-home template. */
export function SchedulingHome() {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  const { status, stages, items } = useSchedulingHome();
  const shortcuts = useShortcuts(SHORTCUTS);
  const week = t("scheduling.home.week", {
    week: weekNumberOf(status.week),
    from: formatDay(status.week),
    to: formatDay(addDays(status.week, 6)),
  });
  return (
    <AreaHomeView
      id="scheduling"
      title={t("shell.nav.scheduling")}
      description={`${week} · ${t("scheduling.home.description")}`}
      stripLabel={week}
      stages={stages}
      notice={<NextStep status={status} />}
      inbox={{
        title: t("hub.schedHome.inbox"),
        kinds: [{ id: "assign", label: t("hub.schedHome.kindAssign") }],
        items,
        isLoading: status.isLoading,
        error: status.isError
          ? { label: t("kit.inbox.error"), onRetry: status.refetch }
          : undefined,
        viewAll: { to: "/quadrants/assignments" },
      }}
      shortcuts={shortcuts}
    />
  );
}
