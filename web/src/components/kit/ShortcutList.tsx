import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface AreaShortcut {
  id: string;
  label: string;
  /** One muted line beside the label (truncated when the row is narrow). */
  description?: string;
  /** Without a link the row is plain text (a public figure with no detail page). */
  link?: Pick<LinkProps, "to" | "search" | "params">;
  /** Optional status on the right (a `StatusBadge`, a short count line). */
  status?: ReactNode;
}

const ROW = "flex h-10 min-w-0 items-center gap-3 px-5 text-ink no-underline";

function RowContent({ item }: { item: AreaShortcut }) {
  return (
    <>
      <span className="flex min-w-0 flex-1 items-baseline gap-3">
        <span className="flex-none text-label font-medium">{item.label}</span>
        {item.description && (
          <span className="min-w-0 truncate text-caption text-ink-2">{item.description}</span>
        )}
      </span>
      {item.status && (
        <span className="flex-none text-label text-ink-2 tabular-nums">{item.status}</span>
      )}
      {item.link && <ChevronRight aria-hidden="true" className="size-4 flex-none text-ink-3" />}
    </>
  );
}

/**
 * Compact 40 px rows (label and a muted one-line description on the same line, status, chevron).
 * `columns={2}` lays them out as a two-column link grid when the container is wide enough.
 */
export function ShortcutList({
  items,
  columns = 1,
}: {
  items: readonly AreaShortcut[];
  columns?: 1 | 2;
}) {
  return (
    <div className="@container -mb-px">
      <ul className={cn("m-0 grid list-none p-0", columns === 2 && "@2xl:grid-cols-2")}>
        {items.map((item) => (
          <li
            key={item.id}
            className={cn("min-w-0 border-b border-line", columns === 2 && "@2xl:odd:border-r")}
          >
            {item.link ? (
              <Link {...item.link} className={`${ROW} hover:bg-surface-muted`}>
                <RowContent item={item} />
              </Link>
            ) : (
              <div className={ROW}>
                <RowContent item={item} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
