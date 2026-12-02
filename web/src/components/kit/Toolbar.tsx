import type { ReactNode } from "react";

/**
 * One row above content: filters and chips on the left, view controls and actions on the right.
 * Items sit on the control line (bottom), so a labelled field and a bare button align.
 */
export function Toolbar({ start, end }: { start?: ReactNode; end?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-end gap-2">{start}</div>
      {end && <div className="flex flex-none flex-wrap items-end gap-2">{end}</div>}
    </div>
  );
}
