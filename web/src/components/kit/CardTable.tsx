import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface CardTableColumn<Row> {
  id: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  /** `end`: numbers, right-aligned with tabular figures. */
  align?: "start" | "end";
  /** `low`: hidden while the card is narrow (the rail beside it); the row stays readable. */
  priority?: "high" | "low";
  /** `nowrap` keeps codes, numbers and short values on one line; text wraps by default. */
  fit?: "wrap" | "nowrap";
}

interface CardTableProps<Row> {
  /** Accessible name of the table. */
  label: string;
  columns: readonly CardTableColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
}

function columnClass<Row>(column: CardTableColumn<Row>) {
  return cn(
    "px-3",
    column.align === "end" && "text-right font-mono tabular-nums",
    column.fit === "nowrap" || column.align === "end" ? "whitespace-nowrap" : "whitespace-normal",
    column.priority === "low" && "hidden @4xl:table-cell",
  );
}

function CardTableHead<Row>({ columns }: { columns: readonly CardTableColumn<Row>[] }) {
  return (
    <TableHeader className="bg-surface-muted">
      <TableRow>
        {columns.map((column) => (
          <TableHead
            key={column.id}
            scope="col"
            className={cn(
              "h-auto py-2 font-mono text-caption font-semibold tracking-wide text-ink-2 uppercase",
              columnClass(column),
              "whitespace-normal",
            )}
          >
            {column.header}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );
}

/**
 * A small read-only table inside a `Section` (`inset="flush"`): compact cells, wrapping text,
 * low-priority columns hidden while the card is narrow, and horizontal scroll inside the card
 * as the last resort. Server lists use `data-table/DataTable` instead.
 */
export function CardTable<Row>({ label, columns, rows, rowKey }: CardTableProps<Row>) {
  return (
    <div className="@container min-w-0">
      <Table aria-label={label} className="text-label">
        <CardTableHead columns={columns} />
        <TableBody>
          {rows.map((row) => (
            <TableRow key={rowKey(row)}>
              {columns.map((column) => (
                <TableCell key={column.id} className={cn("py-2", columnClass(column))}>
                  {column.cell(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
