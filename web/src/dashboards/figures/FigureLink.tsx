import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { FigureTarget } from "./figure-link";

const LINK = "text-action underline underline-offset-2 hover:text-action-strong";

/** The API's exact filters, forwarded unchanged; with no target the text stays plain. */
export function FigureLink({
  target,
  children,
  className = LINK,
}: {
  target: FigureTarget | null;
  children: ReactNode;
  className?: string;
}) {
  if (target === null) return children;
  return target.kind === "samples" ? (
    <Link to="/dashboards/prevalence/samples" search={target.filters} className={className}>
      {children}
    </Link>
  ) : (
    <Link to="/dashboards/operations/sources" search={target.search} className={className}>
      {children}
    </Link>
  );
}
