import type { ReactNode } from "react";

/**
 * The action row of a form inside a dialog or a quick view (where a sticky `FormFooter` does not
 * apply): a hairline, then secondary actions and the primary one last, bottom right.
 */
export function DialogActions({ children }: { children: ReactNode }) {
  return (
    <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
      {children}
    </div>
  );
}
