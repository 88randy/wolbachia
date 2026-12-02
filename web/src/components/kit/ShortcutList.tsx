import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export interface AreaShortcut {
  id: string;
  label: string;
  /** One quiet line under the label. */
  description?: string;
  /** Without a link the row is plain text (a public figure with no detail page). */
  link?: Pick<LinkProps, "to" | "search" | "params">;
  /** Optional status on the right (a `StatusBadge`, a short count line). */
  status?: ReactNode;
}

const ROW = "flex min-w-0 items-center gap-3 px-5 py-3 text-ink no-underline";

function RowContent({ item }: { item: AreaShortcut }) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-label font-medium">{item.label}</span>
        {item.description && <span className="text-caption text-ink-2">{item.description}</span>}
      </span>
      {item.status && (
        <span className="flex-none text-label text-ink-2 tabular-nums">{item.status}</span>
      )}
      {item.link && <ChevronRight aria-hidden="true" className="size-4 flex-none text-ink-3" />}
    </>
  );
}

/** The rows of `AreaShortcuts` and of the index variant of `AreaHome`: label, status, chevron. */
export function ShortcutList({ items }: { items: readonly AreaShortcut[] }) {
  return (
    <ul className="m-0 list-none divide-y divide-line p-0">
      {items.map((item) => (
        <li key={item.id}>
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
  );
}
