import type { ReactNode } from "react";
import { InfoHint } from "../../ui/InfoHint";

/** A figure with no value yet: compact and muted, "—" and the reason in a tooltip. */
export function FigureUnavailable({ label, reason }: { label: ReactNode; reason: string }) {
  return (
    <li className="flex min-w-0 items-center gap-2 self-start rounded-xl border border-dashed border-line bg-surface-muted px-3 py-1">
      <span className="min-w-0 flex-1 truncate text-caption font-medium text-ink-2">{label}</span>
      <span className="font-mono text-label text-ink-2">—</span>
      <InfoHint text={reason} />
    </li>
  );
}
