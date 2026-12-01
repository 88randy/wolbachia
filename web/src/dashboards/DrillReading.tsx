import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CardSkeleton } from "../ui/CardSkeleton";
import { EmptyState } from "../ui/EmptyState";
import { ErrorState } from "../ui/ErrorState";
import { DrillReadingRecord } from "./DrillReadingRecord";
import { drillReadingsOptions } from "./drilldown-query";
import type { DrillScope } from "./drilldown-query";

interface ReadingProps {
  scope: DrillScope;
  point: string;
  week: string;
  reading: string;
  pointCode: string;
}
export function DrillReading({ scope, point, week, reading, pointCode }: ReadingProps) {
  const { t } = useTranslation();
  const query = useQuery(drillReadingsOptions(scope, { point, week, code: reading, page: 1 }));
  const row = query.data?.results[0];
  if (query.isError)
    return (
      <ErrorState
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  if (query.isPending) return <CardSkeleton />;
  if (!row) return <EmptyState kind="noResults" message={t("analytics.w53.unknown")} />;
  return <DrillReadingRecord reading={row} point={point} week={week} pointCode={pointCode} />;
}
