import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { ScrollRegion } from "../../ui/ScrollRegion";

export interface ChartTableColumn {
  key: string;
  label: ReactNode;
  /** Numbers sit right-aligned in tabular figures. The first column is the row header. */
  numeric?: boolean;
}

export interface ChartTableRow {
  key: string;
  cells: Readonly<Record<string, ReactNode>>;
}

export interface ChartTableData {
  columns: readonly ChartTableColumn[];
  rows: readonly ChartTableRow[];
}

interface ChartDataTableProps extends ChartTableData {
  /** Names the scroll region and the table (screen readers list tables by it). */
  title: string;
  defaultOpen?: boolean;
  /** Controlled disclosure (e.g. a bookmarkable `?view=table`). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const HEAD = "font-mono text-caption tracking-wide text-ink-2 uppercase";

function DataRows({ columns, rows }: ChartTableData) {
  return rows.map((row) => (
    <TableRow key={row.key}>
      {columns.map((column, index) =>
        index === 0 ? (
          <th
            key={column.key}
            scope="row"
            className="sticky left-0 bg-surface p-2 text-left align-top font-medium whitespace-nowrap"
          >
            {row.cells[column.key]}
          </th>
        ) : (
          <TableCell
            key={column.key}
            className={cn(
              "align-top",
              column.numeric && "text-right whitespace-nowrap tabular-nums",
            )}
          >
            {row.cells[column.key]}
          </TableCell>
        ),
      )}
    </TableRow>
  ));
}

function TableView({ title, columns, rows }: ChartTableData & { title: string }) {
  return (
    <ScrollRegion label={title} className="mt-2 overflow-x-auto rounded-xl border border-line">
      <table aria-label={title} className="w-full border-separate border-spacing-0 text-label">
        <TableHeader className="sticky top-0 z-10 bg-surface-muted">
          <TableRow>
            {columns.map((column) => (
              <TableHead
                key={column.key}
                scope="col"
                className={cn(HEAD, column.numeric && "text-right")}
              >
                {column.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          <DataRows columns={columns} rows={rows} />
        </TableBody>
      </table>
    </ScrollRegion>
  );
}

/**
 * The equivalent of a chart (or map): the same rows and units, behind a disclosure under the
 * chart, keyboard-scrollable. The one chart table of the app.
 */
export function ChartDataTable({ title, columns, rows, ...disclosure }: ChartDataTableProps) {
  const { t } = useTranslation();
  const [localOpen, setLocalOpen] = useState(disclosure.defaultOpen ?? false);
  const isOpen = disclosure.open ?? localOpen;
  const setOpen = disclosure.onOpenChange ?? setLocalOpen;
  return (
    <Collapsible open={isOpen} onOpenChange={setOpen} className="border-t border-line pt-3">
      <CollapsibleTrigger className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-label font-semibold text-action hover:bg-tint">
        <ChevronDown
          aria-hidden="true"
          className={cn("size-4 transition-transform", isOpen && "rotate-180")}
        />
        {t(isOpen ? "analytics.chart.hideTable" : "analytics.chart.showTable")}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <TableView title={title} columns={columns} rows={rows} />
      </CollapsibleContent>
    </Collapsible>
  );
}
