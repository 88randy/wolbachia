import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { useLanguage } from "../../i18n/use-language";
import { Skeleton } from "../../ui/Skeleton";
import { StatusPill } from "../../ui/StatusPill";
import type { Tone } from "../../ui/tone";

type Target = Pick<LinkProps, "to" | "search" | "params">;

export interface Stage {
  id: string;
  label: string;
  /** Undefined while loading (skeleton); the number links to the list behind it. */
  value: number | undefined;
  link: Target;
  /** One quiet line under the number ("Por despachar: 3"). */
  sub?: ReactNode;
  /** The exception where it happens: tinted pill linking to the filtered list. */
  badge?: { tone: Tone; label: string; link: Target };
  /** A badge the user cannot open yet, with the reason (never an empty slot). */
  note?: ReactNode;
}

function StageValue({ stage }: { stage: Stage }) {
  const { language } = useLanguage();
  return (
    <Link
      {...stage.link}
      className="w-max font-mono text-3xl leading-9 font-semibold text-ink tabular-nums no-underline hover:text-action-strong"
    >
      {stage.value === undefined ? (
        <Skeleton shape="value" />
      ) : (
        stage.value.toLocaleString(language)
      )}
    </Link>
  );
}

function StageCard({ stage, isLast }: { stage: Stage; isLast: boolean }) {
  return (
    <li className="relative flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-5 shadow-card">
      <span className="text-label font-medium text-ink-2">{stage.label}</span>
      <StageValue stage={stage} />
      <div className="flex min-h-6 flex-wrap items-center gap-2 text-caption text-ink-2">
        {stage.sub}
        {stage.badge && (
          <Link {...stage.badge.link} className="no-underline">
            <StatusPill tone={stage.badge.tone}>{stage.badge.label}</StatusPill>
          </Link>
        )}
        {stage.note}
      </div>
      {!isLast && (
        <ChevronRight
          aria-hidden="true"
          className="absolute top-1/2 -right-4 z-10 hidden size-4 -translate-y-1/2 text-ink-3 @3xl:block"
        />
      )}
    </li>
  );
}

/**
 * Where things are now, stage by stage (built from the shadcn dashboard-01 section cards). Each
 * stage carries its exception badge, so a problem shows on the stage where it happens.
 */
export function StatusStrip({ label, stages }: { label: string; stages: readonly Stage[] }) {
  return (
    <div className="@container min-w-0">
      <ol
        aria-label={label}
        className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-6 p-0"
      >
        {stages.map((stage, index) => (
          <StageCard key={stage.id} stage={stage} isLast={index === stages.length - 1} />
        ))}
      </ol>
    </div>
  );
}
