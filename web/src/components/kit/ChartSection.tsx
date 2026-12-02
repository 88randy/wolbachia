import type { ReactNode } from "react";
import { ChartDataTable } from "./ChartDataTable";
import type { ChartTableData } from "./ChartDataTable";
import { Section } from "./Section";

export interface ChartSectionTable extends ChartTableData {
  /** Defaults to the section title. */
  title?: string;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

interface ChartSectionProps {
  /** States what the chart shows; it also names the equivalent table. */
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** The Recharts drawing (or map). Omit it when no row has a value: the table still lists them. */
  chart?: ReactNode;
  /** The same rows and units as the chart. */
  table: ChartSectionTable;
  /** Notes, pager or empty state under the chart, before its table. */
  children?: ReactNode;
  /** Anchor for links that open this chart (`#id`). */
  id?: string;
}

/** Dashboard template, part 2: a chart card whose equivalent table sits under the chart. */
export function ChartSection(props: ChartSectionProps) {
  const { title, description, actions, chart, table, children, id } = props;
  return (
    <div id={id} className="min-w-0 scroll-mt-4">
      <Section title={title} description={description} actions={actions}>
        <div className="flex min-w-0 flex-col gap-4">
          {chart}
          {children}
          {table.rows.length > 0 && <ChartDataTable {...table} title={table.title ?? title} />}
        </div>
      </Section>
    </div>
  );
}
