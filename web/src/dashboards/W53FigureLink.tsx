import { Link, useSearch } from "@tanstack/react-router";
import type { CSSProperties, ReactNode } from "react";
import { useCan } from "../session/use-can";
import type { W53Block, W53Dashboard } from "./w53-query";
import { drillOriginSearch } from "./drilldown-search";

interface W53FigureLinkProps {
  block?: W53Block;
  totals?: W53Dashboard["totals"];
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/** Links carry server-provided filters; a block opens the side panel over the dashboard. */
export function W53FigureLink({ block, totals, children, ...props }: W53FigureLinkProps) {
  const can = useCan();
  const search = useSearch({ strict: false });
  if (block?.block_code && can("reading.read") && can("quadrant.read")) {
    const origin = drillOriginSearch({ ...block.link_filters, ...search }, block.link_filters.week);
    return (
      <Link to="/dashboards/entomology" search={{ ...origin, peek: block.block_code }} {...props}>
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
        {...props}
      >
        {children}
      </Link>
    );
  }
  return <span {...props}>{children}</span>;
}
