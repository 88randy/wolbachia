import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Tone } from "../../ui/tone";

export interface TimelineEntry {
  id: string;
  title: ReactNode;
  /** ISO instant for `<time dateTime>`; `when` is its formatted text. */
  dateTime: string;
  when: ReactNode;
  detail?: ReactNode;
  tone?: Tone;
}

const DOT: Record<Tone, string> = {
  success: "bg-success-fg",
  warning: "bg-warning-fg",
  critical: "bg-critical-fg",
  info: "bg-action",
  neutral: "bg-ink-3",
};

function TimelineItem({ entry, hasNext }: { entry: TimelineEntry; hasNext: boolean }) {
  return (
    <li className="relative grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 pb-5 last:pb-0">
      {hasNext && (
        <span aria-hidden="true" className="absolute top-5 bottom-0 left-2 w-px bg-line" />
      )}
      <span
        aria-hidden="true"
        className={cn(
          "mt-1.5 size-2.5 justify-self-center rounded-full ring-4 ring-surface",
          DOT[entry.tone ?? "neutral"],
        )}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-label font-medium text-ink">{entry.title}</span>
          <time dateTime={entry.dateTime} className="font-mono text-caption text-ink-2">
            {entry.when}
          </time>
        </div>
        {entry.detail && (
          <div className="text-label whitespace-pre-wrap text-ink-2 [overflow-wrap:anywhere]">
            {entry.detail}
          </div>
        )}
      </div>
    </li>
  );
}

/** The history of a record, oldest first, on one vertical rail (dot color = registry tone). */
export function Timeline({ entries, label }: { entries: readonly TimelineEntry[]; label: string }) {
  return (
    <ol aria-label={label} className="m-0 flex list-none flex-col p-0">
      {entries.map((entry, index) => (
        <TimelineItem key={entry.id} entry={entry} hasNext={index < entries.length - 1} />
      ))}
    </ol>
  );
}
