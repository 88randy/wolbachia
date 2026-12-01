import { Link, useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useCan } from "../session/use-can";
import type { W53Block, W53Dashboard } from "./w53-query";
import { drillOriginSearch } from "./drilldown-search";

interface W53FigureLinkProps {
  block?: W53Block;
  totals?: W53Dashboard["totals"];
  children: ReactNode;
  className?: string;
}

/** Links carry server-provided filters; record permissions gate the destination. */
export function W53FigureLink({ block, totals, children, className }: W53FigureLinkProps) {
  const can = useCan();
  const search = useSearch({ strict: false });
  if (block?.block_code && can("reading.read") && can("quadrant.read")) {
    return (
      <Link
        to="/dashboards/entomology/blocks/$blockCode"
        params={{ blockCode: block.block_code }}
        search={drillOriginSearch({ ...block.link_filters, ...search }, block.link_filters.week)}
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
