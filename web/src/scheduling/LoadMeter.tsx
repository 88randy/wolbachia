import { CircleCheck, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { useFormatNumber } from "../format/use-formatters";
import { Skeleton } from "../ui/Skeleton";

const NEAR = 0.85;

type MeterState = "loading" | "error" | "ready";

interface MeterProps {
  name: string;
  /** Pending points of the busiest day. */
  peak: number;
  target: number;
  weekPending: number;
  state?: MeterState;
}

function LoadSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5" role="status" aria-label={t("common.table.loading")}>
      <Skeleton />
      <Skeleton />
      <Skeleton />
      <Skeleton />
    </div>
  );
}

function loadLevel(ratio: number) {
  if (ratio > 1) return { isWarn: true, verdict: "scheduling.assign.overTarget" } as const;
  if (ratio >= NEAR) return { isWarn: true, verdict: "scheduling.assign.nearTarget" } as const;
  return { isWarn: false, verdict: "scheduling.assign.okTarget" } as const;
}

function LoadVerdict({ ratio }: { ratio: number }) {
  const { t } = useTranslation();
  const { isWarn, verdict } = loadLevel(ratio);
  const Icon = isWarn ? TriangleAlert : CircleCheck;
  return (
    <p
      className={cn(
        "m-0 flex items-center gap-1.5 text-xs leading-4 font-medium",
        isWarn ? "text-warning-fg" : "text-success-fg",
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {t(verdict)}
    </p>
  );
}

/** Load against target: a bar plus words and an icon, never color alone. */
export function LoadMeter({ name, peak, target, weekPending, state = "ready" }: MeterProps) {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  if (state === "error") return null;
  if (state === "loading") return <LoadSkeleton />;
  const ratio = target > 0 ? peak / target : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <Progress
        value={Math.min(100, ratio * 100)}
        aria-label={t("scheduling.assign.loadLabel", { name })}
        className={cn(
          "h-2.5 bg-tint [&>[data-slot=progress-indicator]]:bg-action",
          loadLevel(ratio).isWarn && "[&>[data-slot=progress-indicator]]:bg-warning-fg",
        )}
      />
      <p className="m-0 text-label leading-5 font-semibold text-ink tabular-nums">
        {t("scheduling.assign.loadPeak", {
          load: formatNumber(peak),
          target: formatNumber(target),
        })}
      </p>
      <LoadVerdict ratio={ratio} />
      <p className="m-0 text-xs text-ink-2 tabular-nums">
        {t("scheduling.assign.loadWeek", { count: formatNumber(weekPending) })}
      </p>
    </div>
  );
}
