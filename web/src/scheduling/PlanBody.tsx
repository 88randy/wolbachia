import { useTranslation } from "react-i18next";
import { Pager } from "../data-table/Pager";
import { useCan } from "../session/use-can";
import { Button } from "../ui/Button";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { InlineNotice } from "../ui/InlineNotice";
import { GenerateWeekButton } from "./GenerateWeekButton";
import { ReassignCard } from "./ReassignCard";
import { ScheduleDayList } from "./ScheduleDayList";
import { ScheduleMatrix } from "./ScheduleMatrix";
import type { Plan } from "./use-plan";

interface Props {
  plan: Plan;
  nameOf: (id: string | null) => string;
  ids: readonly string[];
}

/** The selected courier's day and, for who manages the schedule, the reassignment beside it. */
function DayWork({ plan, nameOf, ids }: Props) {
  const canManage = useCan()("schedule.manage");
  const selected = plan.courier;
  const pending = plan.tasks.filter((task) => !task.is_completed && task.courier === selected);
  const options = ids
    .filter((id) => id !== selected)
    .map((id) => ({ id, name: nameOf(id), load: plan.loads.get(id)?.get(plan.day) ?? 0 }));
  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <ScheduleDayList plan={plan} tasks={plan.tasks} courierName={nameOf(selected ?? null)} />
        <Pager paging={plan.paging} controller={plan.controller} />
      </div>
      {canManage && selected && (
        <ReassignCard
          key={`${selected}:${plan.day}`}
          week={plan.week}
          isReadBlocked={plan.isRefreshing || plan.isError || plan.isTasksError}
          pending={pending}
          fromName={nameOf(selected)}
          revision={plan.revision}
          target={plan.target}
          options={options}
        />
      )}
    </div>
  );
}

function CenterGap({ plan }: { plan: Plan }) {
  const { t } = useTranslation();
  const action = (
    <Button variant="secondary" size="sm" onClick={plan.viewAllCenters}>
      {t("scheduling.plan.allCenters")}
    </Button>
  );
  return (
    <InlineNotice tone="warning" action={action}>
      <p>{t("scheduling.plan.centerGap")}</p>
    </InlineNotice>
  );
}

/** W26 body: the couriers × days matrix, then the chosen day; each state scoped to its part. */
export function PlanBody(props: Props) {
  const { plan, nameOf } = props;
  const canManage = useCan()("schedule.manage");
  if (plan.isCenterUnsupported) return <CenterGap plan={plan} />;
  if (plan.isError && plan.taskCount === 0) return <ErrorState onRetry={plan.refetch} />;
  if (plan.isLoading) return <CardSkeleton />;
  const emptyAction = canManage ? (
    <GenerateWeekButton week={plan.week} variant="secondary" />
  ) : undefined;
  return (
    <>
      {plan.isError && <ErrorState onRetry={plan.refetch} />}
      <ScheduleMatrix plan={plan} nameOf={nameOf} emptyAction={emptyAction} />
      {plan.taskCount > 0 && <DayWork {...props} />}
    </>
  );
}
