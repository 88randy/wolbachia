import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useCan } from "../session/use-can";
import type { W53Block, W53Dashboard } from "./w53-query";

interface W53FigureLinkProps {
  block?: W53Block;
  totals?: W53Dashboard["totals"];
  children: ReactNode;
  className?: string;
}

/** Links carry server-provided filters; record permissions gate the destination. */
export function W53FigureLink({ block, totals, children, className }: W53FigureLinkProps) {
  const can = useCan();
  if (block?.block_code && can("reading.read") && can("quadrant.read")) {
    return (
      <Link
        to="/dashboards/entomology/blocks/$blockCode"
        params={{ blockCode: block.block_code }}
        search={block.link_filters}
        className={className}
      >
        {children}
      </Link>
    );
  }
  if (totals) {
    return (
      <Link
        to="/dashboards/entomology"
        search={{ ...totals.link_filters, view: "table" }}
        hash="entomology-blocks"
        className={className}
      >
        {children}
      </Link>
    );
  }
  return <span className={className}>{children}</span>;
}
