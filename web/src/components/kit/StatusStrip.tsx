import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { ChevronRight, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { useLanguage } from "../../i18n/use-language";
import { Skeleton } from "../../ui/Skeleton";
import { StatusPill } from "../../ui/StatusPill";
import { Tooltip } from "../../ui/Tooltip";
import type { Tone } from "../../ui/tone";

type Target = Pick<LinkProps, "to" | "search" | "params">;

export interface Stage {
  id: string;
  label: string;
  /** Undefined while loading (skeleton); the number links to the list behind it. */
  value: number | undefined;
  /** What the number counts ("lotes", "traslados"): never a quantity it is not. */
  unit: string;
  link: Target;
  /** One quiet line under the number ("Por despachar: 3"). */
  sub?: ReactNode;
  /**
   * The exception where it happens: a compact pill (a count, or a dash when it cannot be read yet)
   * whose full text is its tooltip and accessible name; it links to the filtered list when it can.
   */
  badge?: { tone: Tone; count: ReactNode; label: string; link?: Target };
  /** Set when a readable figure has no source yet: "—" plus this reason (no permission = no stage). */
  unavailable?: string;
  /** The read failed: a retry control with this text replaces the number, the rest of the page stays. */
  error?: { label: string; onRetry: () => void };
}

function StageRetry({ error }: { error: NonNullable<Stage["error"]> }) {
  return (
    <Tooltip content={error.label}>
      <button
        type="button"
        aria-label={error.label}
        onClick={error.onRetry}
        className="inline-flex size-7 items-center justify-center rounded-md text-critical-fg hover:bg-surface-muted"
      >
        <RotateCw aria-hidden="true" className="size-4" />
      </button>
    </Tooltip>
  );
}

function StageFigure({ stage }: { stage: Stage }) {
  const { language } = useLanguage();
  if (stage.error) return <StageRetry error={stage.error} />;
  if (stage.unavailable !== undefined)
    return (
      <Tooltip content={stage.unavailable}>
        <button
          type="button"
          aria-label={stage.unavailable}
          className="w-max cursor-help font-mono text-xl leading-7 font-semibold text-ink-3"
        >
          —
        </button>
      </Tooltip>
    );
  // While loading there is no number to name the link: the skeleton stands alone.
  if (stage.value === undefined) return <Skeleton shape="value" />;
  return (
    <Link
      {...stage.link}
      className="w-max font-mono text-xl leading-7 font-semibold text-ink tabular-nums no-underline hover:text-action-strong"
    >
      {stage.value.toLocaleString(language)}
    </Link>
  );
}

function StageBadge({ badge }: { badge: NonNullable<Stage["badge"]> }) {
  const pill = <StatusPill tone={badge.tone}>{badge.count}</StatusPill>;
  return (
    <Tooltip content={badge.label}>
      {badge.link ? (
        <Link {...badge.link} aria-label={badge.label} className="no-underline">
          {pill}
        </Link>
      ) : (
        <button type="button" aria-label={badge.label} className="cursor-help">
          {pill}
        </button>
      )}
    </Tooltip>
  );
}

function StageCard({ stage, isLast }: { stage: Stage; isLast: boolean }) {
  return (
    <li className="relative flex min-w-0 flex-col gap-0.5 rounded-xl border border-line bg-surface px-4 py-3 shadow-card">
      <span className="flex min-h-6 items-center truncate text-caption font-medium text-ink-2">
        {stage.label}
      </span>
      <div className="flex items-baseline gap-1.5">
        <StageFigure stage={stage} />
        <span className="text-caption text-ink-2">{stage.unit}</span>
      </div>
      {/* The badge sits under the figure, so it never squeezes the stage label. */}
      {(stage.sub || stage.badge) && (
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          {stage.sub && <span className="truncate text-caption text-ink-2">{stage.sub}</span>}
          {stage.badge && <StageBadge badge={stage.badge} />}
        </div>
      )}
      {!isLast && (
        <ChevronRight
          aria-hidden="true"
          className="absolute top-1/2 -right-4 z-10 hidden size-4 -translate-y-1/2 text-ink-3 @2xl:block"
        />
      )}
    </li>
  );
}

/**
 * Where things are now, stage by stage (from the shadcn dashboard-01 section cards): one compact
 * row whose 2 to 4 cards share the width. Each stage carries its exception badge, so a problem
 * shows where it happens.
 */
export function StatusStrip({ label, stages }: { label: string; stages: readonly Stage[] }) {
  return (
    <div className="@container min-w-0">
      <ol
        aria-label={label}
        className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-x-6 gap-y-3 p-0"
      >
        {stages.map((stage, index) => (
          <StageCard key={stage.id} stage={stage} isLast={index === stages.length - 1} />
        ))}
      </ol>
    </div>
  );
}
