import type { ReactNode } from "react";

/**
 * The page column of every template: centered, max 80rem, 24 px gutters (16 px on phones).
 * The shell breadcrumb uses the same column, so the trail and the page title line up.
 */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <section className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-6 px-4 pt-5 pb-16 sm:px-6">
      {children}
    </section>
  );
}
