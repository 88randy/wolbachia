import { CalendarCheck, MapPin, RotateCw, Route } from "lucide-react-native";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { BigActionCard } from "../../ui/BigActionCard.tsx";
import { EmptyState } from "../../ui/EmptyState.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { Skeleton } from "../../ui/Skeleton.tsx";
import { UnfinishedNotice } from "../ovitrap-check/UnfinishedNotice.tsx";
import type { DayTask } from "./domain.ts";
import { RouteCard } from "./RouteCard.tsx";
import { displayPointCode } from "./point-code.ts";
import { taskSummary } from "./presentation.ts";
import { RouteProblems } from "./RouteProblems.tsx";
import { RouteProgress } from "./RouteProgress.tsx";
import { useM06 } from "./use-m-06.ts";
import { useStartTask } from "./use-start-task.ts";

type RouteModel = ReturnType<typeof useM06>;

function NextTaskCard({
  next,
  start,
}: {
  readonly next: DayTask;
  readonly start: ReturnType<typeof useStartTask>;
}) {
  const t = useT();
  const locale = useLocale();
  return (
    <BigActionCard
      icon={Route}
      title={t("field.day.point", { code: displayPointCode(next.task.point_code) })}
      body={taskSummary(next, { t, locale })}
      actionLabel={t("field.day.start")}
      onPress={() => {
        start(next.task);
      }}
    />
  );
}

function failedNavigationPoint(model: RouteModel): string | null {
  const navigation = model.state?.navigation;
  return navigation?.outcome && navigation.outcome !== "launched" ? navigation.pointId : null;
}

function OtherRoutes({
  model,
  start,
}: {
  readonly model: RouteModel;
  readonly start: ReturnType<typeof useStartTask>;
}) {
  const failedPoint = failedNavigationPoint(model);
  return model.tasks
    .filter((row) => row.task.id !== model.nextTask?.task.id)
    .map((row) => (
      <RouteCard
        key={row.task.id}
        row={row}
        isActing={model.isActing}
        navigationFailed={failedPoint === row.task.id}
        onDirections={() => {
          void model.navigate(row.task);
        }}
        onStart={() => {
          start(row.task);
        }}
      />
    ));
}

function RouteList({
  model,
  start,
}: {
  readonly model: RouteModel;
  readonly start: ReturnType<typeof useStartTask>;
}) {
  const next = model.nextTask;
  return (
    <>
      <RouteProgress completed={model.completed} total={model.total} />
      {next === undefined ? null : <NextTaskCard next={next} start={start} />}
      <OtherRoutes model={model} start={start} />
    </>
  );
}

function RouteBody({
  model,
  start,
}: {
  readonly model: RouteModel;
  readonly start: ReturnType<typeof useStartTask>;
}) {
  const t = useT();
  if (model.state === null) return model.isLoading ? <Skeleton /> : null;
  if (model.phase === "empty")
    return (
      <EmptyState
        icon={MapPin}
        title={t("field.day.empty")}
        message={t("field.day.emptyHint")}
        actionLabel={t("field.action.refresh")}
        actionIcon={RotateCw}
        onAction={() => {
          void model.refresh();
        }}
      />
    );
  return <RouteList model={model} start={start} />;
}

/** Mi ruta: where you are in the day, what is next, and every point with how to get there. */
export function P9Screen() {
  const model = useM06();
  const t = useT();
  const { push } = useNavigation();
  const start = useStartTask();
  return (
    <ScreenScaffold
      tab="day"
      header={<AppHeader title={t("field.day.title")} />}
      footer={
        model.phase === "complete" ? (
          <PrimaryButton
            icon={CalendarCheck}
            label={t("field.day.closeShift")}
            onPress={() => {
              push({ name: "closeShift" });
            }}
          />
        ) : undefined
      }
    >
      <UnfinishedNotice />
      <RouteProblems model={model} />
      <RouteBody model={model} start={start} />
    </ScreenScaffold>
  );
}
