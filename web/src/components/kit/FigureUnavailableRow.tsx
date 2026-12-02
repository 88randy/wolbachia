import { Children } from "react";
import type { ReactNode } from "react";

/**
 * The figures without a value as compact chips (children are `FigureUnavailable`s), placed in
 * the `DashboardMeta` line so they never take a full tile or a row of their own.
 */
export function FigureUnavailableRow({ label, children }: { label: string; children: ReactNode }) {
  if (Children.count(children) === 0) return null;
  return (
    <ul aria-label={label} className="m-0 flex min-w-0 list-none flex-wrap items-center gap-2 p-0">
      {children}
    </ul>
  );
}
