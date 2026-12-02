import { Children } from "react";
import type { ReactNode } from "react";

/**
 * The figures without a value, as one compact wrapping row under the `FigureRow` (children are
 * `FigureUnavailable`s), so they never take a full tile or a lonely grid row.
 */
export function FigureUnavailableRow({ label, children }: { label: string; children: ReactNode }) {
  if (Children.count(children) === 0) return null;
  return (
    <ul aria-label={label} className="-mt-3 mb-0 flex min-w-0 list-none flex-wrap gap-2 p-0">
      {children}
    </ul>
  );
}
