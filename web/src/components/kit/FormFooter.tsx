import type { ReactNode } from "react";

/**
 * The action bar of a form, sticky at the bottom of the scrolling page: a status line on the
 * left (what will happen, unsaved changes), then secondary actions and the primary one right.
 */
export function FormFooter({ status, children }: { status?: ReactNode; children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-line bg-surface/95 px-6 py-4 backdrop-blur-sm">
      <p className="m-0 min-w-0 flex-1 text-label text-ink-2">{status}</p>
      <div className="flex flex-none flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
