import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ViewLink {
  id: string;
  label: ReactNode;
  link: Pick<LinkProps, "to" | "search">;
  isCurrent: boolean;
}

/**
 * The views of a list (`ListPage` `views` slot) when each view is its own address: compact
 * links on one row, the current one marked (`aria-current="page"` + weight, never color alone).
 */
export function ViewLinks({ label, views }: { label: string; views: readonly ViewLink[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2">
      {views.map((view) => (
        <Link
          key={view.id}
          {...view.link}
          aria-current={view.isCurrent ? "page" : undefined}
          className={cn(
            "inline-flex h-8 items-center rounded-lg border px-3 text-label font-medium",
            view.isCurrent
              ? "border-action bg-tint font-semibold text-ink"
              : "border-line bg-surface text-ink-2 hover:border-action hover:text-ink",
          )}
        >
          {view.label}
        </Link>
      ))}
    </nav>
  );
}
