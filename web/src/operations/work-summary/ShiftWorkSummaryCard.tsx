import { Link } from "@tanstack/react-router";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PagerButton } from "../../data-table/PagerButton";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatNumber } from "../../format/use-formatters";
import { Card } from "../../ui/Card";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { EmptyState } from "../../ui/EmptyState";
import { ErrorState } from "../../ui/ErrorState";
import { Refreshing } from "../../ui/Refreshing";
import styles from "../shifts.module.css";
import { useWorkSummary, WORK_PAGE_SIZE } from "./work-summary-query";

const HEAD = "font-mono text-xs font-semibold tracking-wide text-ink-2 uppercase";
const COLUMNS = [
  "shift.summary.type",
  "shift.summary.record",
  "shift.summary.time",
  "shift.summary.status",
] as const satisfies readonly MessageKey[];
const COUNTS = [
  ["points", "shift.summary.points"],
  ["readings", "shift.summary.readings"],
  ["placements", "shift.summary.placements"],
  ["checks", "shift.summary.checks"],
  ["removals", "shift.summary.removals"],
  ["releases", "shift.summary.releases"],
] as const satisfies readonly (readonly [keyof Schemas["WorkSummary"], MessageKey])[];
const TYPE_KEYS: Readonly<Record<string, MessageKey>> = {
  "ovitrap.place": "mobile.eventType.ovitrapPlace",
  "ovitrap.check": "mobile.eventType.ovitrapCheck",
  "ovitrap.remove": "mobile.eventType.ovitrapRemove",
  "ovitrap.replace": "mobile.eventType.ovitrapReplace",
  "ovitrap.relocate": "mobile.eventType.ovitrapRelocate",
  "release.record": "mobile.eventType.releaseRecord",
  "incident.report": "mobile.eventType.incidentReport",
  "fuel.load": "mobile.eventType.fuelLoad",
};

/** W29: what the courier did in the shift, so the supervisor validates seeing the work. */
export function ShiftWorkSummaryCard({ shiftId }: { shiftId: string }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const query = useWorkSummary(shiftId, page);
  if (query.isError && !query.data) return <ErrorState onRetry={() => void query.refetch()} />;
  if (!query.data) return <CardSkeleton />;
  return (
    <Card title={t("shift.summary.title")}>
      <div className="flex flex-col gap-4">
        {query.isFetching && <Refreshing />}
        <SummaryBody summary={query.data} />
        <WorkPager page={page} count={query.data.items.count} onPage={setPage} />
      </div>
    </Card>
  );
}

function SummaryBody({ summary }: { summary: Schemas["WorkSummary"] }) {
  const { t } = useTranslation();
  return (
    <>
      <Counts summary={summary} />
      <Incidents incidents={summary.incidents} />
      <h3 className="text-sm font-semibold">{t("shift.summary.items")}</h3>
      {summary.items.results.length === 0 ? (
        <EmptyState kind="noData" message={t("shift.summary.empty")} />
      ) : (
        <ItemsTable rows={summary.items.results} />
      )}
    </>
  );
}

function WorkPager(props: { page: number; count: number; onPage: (page: number) => void }) {
  const { t } = useTranslation();
  const { page, count, onPage } = props;
  return (
    <nav className="flex items-center gap-2" aria-label={t("table.pager.label")}>
      <PagerButton
        direction="previous"
        label={t("table.pager.previous")}
        isDisabled={page <= 1}
        onPress={() => {
          onPage(page - 1);
        }}
      />
      <PagerButton
        direction="next"
        label={t("table.pager.next")}
        isDisabled={count <= page * WORK_PAGE_SIZE}
        onPress={() => {
          onPage(page + 1);
        }}
      />
    </nav>
  );
}

function Counts({ summary }: { summary: Schemas["WorkSummary"] }) {
  const { t } = useTranslation();
  const number = useFormatNumber();
  return (
    <dl className={styles.facts}>
      {COUNTS.map(([key, label]) => (
        <div key={key}>
          <dt>{t(label)}</dt>
          <dd>{number(summary[key])}</dd>
        </div>
      ))}
    </dl>
  );
}

function Incidents({ incidents }: { incidents: Schemas["WorkSummary"]["incidents"] }) {
  const { t } = useTranslation();
  if (incidents.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold">{t("shift.summary.incidents")}</h3>
      <ul className="flex flex-wrap gap-2">
        {incidents.map((incident) => (
          <li key={incident.id}>
            <Link to="/incidents/$code" params={{ code: incident.code }} className="underline">
              {incident.code}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemsTable({ rows }: { rows: readonly Schemas["WorkItem"][] }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-xl border border-line">
      <Table aria-label={t("shift.summary.items")}>
        <TableHeader className="bg-surface-muted">
          <TableRow>
            {COLUMNS.map((column) => (
              <TableHead key={column} scope="col" className={HEAD}>
                {t(column)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <ItemRow key={row.id} row={row} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function ItemRow({ row }: { row: Schemas["WorkItem"] }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (
    <TableRow>
      <TableCell className="text-[13px]">
        {t(TYPE_KEYS[row.type] ?? "mobile.eventType.unknown")}
      </TableCell>
      <TableCell className="font-mono text-[13px]">
        {row.link?.kind === "incident" ? (
          <Link to="/incidents/$code" params={{ code: row.link.code }} className="underline">
            {row.link.code}
          </Link>
        ) : (
          (row.code ?? "—")
        )}
      </TableCell>
      <TableCell className="text-[13px] tabular-nums">
        <time dateTime={row.device_time}>{format(row.device_time)}</time>
      </TableCell>
      <TableCell className="font-mono text-[13px]">{row.status}</TableCell>
    </TableRow>
  );
}
