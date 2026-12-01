import { useTranslation } from "react-i18next";
import { CardSkeleton } from "../ui/CardSkeleton";
import { EmptyState } from "../ui/EmptyState";
import { ErrorState } from "../ui/ErrorState";
import { DrillPoints } from "./DrillPoints";
import { DrillReading } from "./DrillReading";
import { DrillReadings } from "./DrillReadings";
import { useDrillContext } from "./use-drill-context";

function chosenPointOf(context: ReturnType<typeof useDrillContext>) {
  return context.point.data?.results.find((row) => row.code === context.pointCode);
}

export function W53BlockContent({ context }: { context: ReturnType<typeof useDrillContext> }) {
  const { t } = useTranslation();
  const { block, point, pointCode, reading, scope, week } = context;
  const error = block.error ?? point.error;
  const retry = () => {
    void block.refetch();
    if (pointCode) void point.refetch();
  };
  if (error) return <ErrorState onRetry={retry} />;
  if (block.isPending || (pointCode && point.isPending)) return <CardSkeleton />;
  if (!block.data) return <EmptyState kind="noResults" message={t("analytics.w53.unknown")} />;
  if (!pointCode) return <DrillPoints scope={scope} block={block.data} week={week} />;
  const chosen = chosenPointOf(context);
  if (!chosen) return <EmptyState kind="noResults" message={t("analytics.w53.unknown")} />;
  if (reading)
    return (
      <DrillReading
        scope={scope}
        point={chosen.id}
        week={week}
        reading={reading}
        pointCode={pointCode}
      />
    );
  return <DrillReadings scope={scope} block={block.data} point={chosen} week={week} />;
}
