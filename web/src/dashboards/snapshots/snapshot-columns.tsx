import { Link } from "@tanstack/react-router";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { usePeek } from "../../components/kit/use-peek";
import type { DataTableColumn } from "../../data-table/table-types";
import { SnapshotArea } from "./SnapshotArea";
import { SnapshotMetricName } from "./SnapshotMetricName";
import { SnapshotValue } from "./SnapshotValue";
import { sourceLink, weekLabel } from "./snapshot-display";
import type { MetricSnapshot } from "./snapshot-query";

type Column = DataTableColumn<MetricSnapshot>;

/** The week opens the figure's quick view (a snapshot has no human code or page of its own). */
function WeekLink({ snapshot }: { snapshot: MetricSnapshot }) {
  const peek = usePeek();
  return (
    <Link
      {...peek.linkFor(snapshot.id)}
      className="font-mono font-semibold whitespace-nowrap text-action hover:underline"
    >
      {weekLabel(snapshot)}
    </Link>
  );
}

const IDENTITY_COLUMNS: readonly Column[] = [
  {
    id: "week",
    headerKey: "snapshots.column.week",
    cell: (row) => <WeekLink snapshot={row} />,
  },
  {
    id: "metric",
    headerKey: "snapshots.column.metric",
    cell: (row) => <SnapshotMetricName metric={row.metric} />,
  },
  {
    id: "area",
    headerKey: "snapshots.column.area",
    cell: (row) => <SnapshotArea snapshot={row} />,
  },
];

const FIGURE_COLUMNS: readonly Column[] = [
  {
    id: "value",
    headerKey: "snapshots.column.value",
    align: "end",
    cell: (row) => <SnapshotValue snapshot={row} />,
    link: sourceLink,
  },
  {
    id: "revision",
    headerKey: "snapshots.column.revision",
    align: "end",
    cell: (row) => <span className="font-mono tabular-nums">{row.revision}</span>,
  },
  {
    id: "status",
    headerKey: "snapshots.column.status",
    cell: (row) => (
      <StatusBadge domain="metricSnapshot" state={row.partial ? "partial" : "complete"} />
    ),
  },
];

/**
 * Columns of W80: week, figure, zone, value (a number or "Pendiente"), revision and whether the
 * week was still open. Counts and the protocol live in the quick view.
 */
export const SNAPSHOT_COLUMNS: readonly Column[] = [...IDENTITY_COLUMNS, ...FIGURE_COLUMNS];
