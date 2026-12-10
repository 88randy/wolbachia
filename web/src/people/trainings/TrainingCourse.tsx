import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { trainingsOptions } from "./training-query";
import type { TrainingScope } from "./training-query";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { ErrorState } from "../../ui/ErrorState";
import { InlineNotice } from "../../ui/InlineNotice";
import { VisibilityControl } from "../visibility/VisibilityControl";
import { TrainingCourseCard } from "./TrainingCourseCard";

export function TrainingCourse({ scope, code }: { scope: TrainingScope; code: string }) {
  const { t } = useTranslation();
  const query = useQuery(trainingsOptions(scope, { code }));
  if (query.isPending) return <CardSkeleton />;
  if (query.isError)
    return (
      <ErrorState
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  const course = query.data.results.find((row) => row.code === code);
  if (!course)
    return <InlineNotice tone="warning">{t("trainings.course.unavailable")}</InlineNotice>;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <TrainingCourseCard
        scope={scope}
        course={course}
        isFresh={!query.isFetching && !query.isPlaceholderData}
      />
      <VisibilityControl key={course.id} scope={scope} kind="training" itemId={course.id} />
    </div>
  );
}
