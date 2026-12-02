import type { ReactNode } from "react";

/**
 * Dashboard template, part 1: the headline figures in one row of equal tiles that wraps with the
 * width. Children are `FigureTile`s.
 */
export function FigureRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul
      aria-label={label}
      className="m-0 grid min-w-0 list-none items-start grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 p-0"
    >
      {children}
    </ul>
  );
}
