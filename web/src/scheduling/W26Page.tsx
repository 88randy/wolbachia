import { useNavigate } from "@tanstack/react-router";
import { CalendarPlus, Send } from "lucide-react";
import { useTranslation } from "react-i18next";
import { GuardedButton } from "../components/kit/GuardedButton";
import { ListPage } from "../components/kit/ListPage";
import { useFormatCalendarDate } from "../format/use-formatters";
import { useCan } from "../session/use-can";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";
import { FilterBar } from "../data-table/FilterBar";
import { DayTabs } from "./DayTabs";
import { GenerateWeekButton } from "./GenerateWeekButton";
import { PlanBody } from "./PlanBody";
import { useCouriers } from "./use-directories";
import { usePlan } from "./use-plan";
import type { Plan } from "./use-plan";
import { WeekSwitcher } from "./WeekSwitcher";
import { addDays, weekNumberOf } from "./week-dates";

/** Back to the current week (drops week, day and page from the address). */
function ThisWeek() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const reset = () => {
    void navigate({
      to: ".",
      search: (previous) => ({ ...previous, week: undefined, day: undefined, page: undefined }),
    });
  };
  return (
    <Button variant="tertiary" onClick={reset}>
      {t("scheduling.plan.thisWeek")}
    </Button>
  );
}

function GenerateAction({ plan }: { plan: Plan }) {
  const { t } = useTranslation();
  if (!useCan()("schedule.manage")) return null;
  if (!plan.isCenterUnsupported) return <GenerateWeekButton week={plan.week} />;
  return (
    <GuardedButton
      leadingIcon={<CalendarPlus aria-hidden="true" />}
      blockedReason={t("scheduling.plan.centerGap")}
    >
      {t("scheduling.generate.action")}
    </GuardedButton>
  );
}

/** Pending points of past days: one line with a jump to the first courier and day that has some. */
function PastPending({ plan }: { plan: Plan }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { count, first } = plan.pastPending;
  if (count === 0 || first === undefined) return null;
  const isShown = plan.day === first.day && plan.courier === first.courier;
  const open = () => {
    void navigate({
      to: ".",
      search: (previous) => ({ ...previous, day: first.day, courier: first.courier }),
    });
  };
  const action = !isShown && (
    <Button variant="secondary" size="sm" leadingIcon={<Send aria-hidden="true" />} onClick={open}>
      {t("scheduling.plan.pastAction")}
    </Button>
  );
  return (
    <InlineNotice tone="warning" action={action}>
      <p className="font-semibold">{t("scheduling.plan.pastBanner", { count })}</p>
    </InlineNotice>
  );
}

/**
 * W26 on the list template: day quick tabs in the toolbar (`?day=`), who checks, places or
 * releases what this week (couriers × days; each count opens that courier and day), the day's
 * tasks and a safe way to reassign pending work.
 */
export function W26Page() {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  const plan = usePlan();
  const { nameOf, ids } = useCouriers([...plan.loads.keys()]);
  const range = t("scheduling.plan.weekRange", {
    from: formatDay(plan.week),
    to: formatDay(addDays(plan.week, 6)),
  });
  return (
    <ListPage
      title={t("scheduling.plan.title", { week: weekNumberOf(plan.week, plan.convention) })}
      description={`${range} · ${t("scheduling.plan.description")}`}
      actions={
        <>
          <ThisWeek />
          <WeekSwitcher week={plan.week} />
          <GenerateAction plan={plan} />
        </>
      }
      views={<PastPending plan={plan} />}
      footnote={t("scheduling.plan.serverOrder")}
    >
      <FilterBar controller={plan.controller} start={<DayTabs plan={plan} />} />
      <PlanBody plan={plan} nameOf={nameOf} ids={ids} />
    </ListPage>
  );
}
