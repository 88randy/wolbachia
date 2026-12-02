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
import { Cluster } from "../../components/kit/Cluster";
import { Section } from "../../components/kit/Section";
import { PagerButton } from "../../data-table/PagerButton";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatNumber } from "../../format/use-formatters";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { EmptyState } from "../../ui/EmptyState";
import { ErrorState } from "../../ui/ErrorState";
import { Refreshing } from "../../ui/Refreshing";
import { useWorkSummary, WORK_PAGE_SIZE } from "./work-summary-query";

const HEAD = "font-mono text-caption font-semibold tracking-wide text-ink-2 uppercase";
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

/** W29 (issue 444): what the courier did in the shift, so the supervisor validates seeing the work. */
export function ShiftWorkSummaryCard({ shiftId }: { shiftId: string }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const query = useWorkSummary(shiftId, page);
  if (query.isError && !query.data) return <ErrorState onRetry={() => void query.refetch()} />;
  if (!query.data) return <CardSkeleton />;
  return (
    <Section
      title={t("shift.summary.title")}
      actions={<WorkPager page={page} count={query.data.items.count} onPage={setPage} />}
      inset="flush"
    >
      {query.isFetching && <Refreshing />}
      <div className="flex flex-col gap-4 px-5 py-4">
        <Counts summary={query.data} />
        <Incidents incidents={query.data.incidents} />
      </div>
      <Items rows={query.data.items.results} />
    </Section>
  );
}

function WorkPager(props: { page: number; count: number; onPage: (page: number) => void }) {
  const { t } = useTranslation();
  const { page, count, onPage } = props;
  if (count <= WORK_PAGE_SIZE) return null;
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

/** Six counts in one compact row (two or three per row when narrow). */
function Counts({ summary }: { summary: Schemas["WorkSummary"] }) {
  const { t } = useTranslation();
  const number = useFormatNumber();
  return (
    <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] gap-3">
      {COUNTS.map(([key, label]) => (
        <div key={key} className="flex flex-col gap-0.5 rounded-lg bg-surface-muted px-3 py-2">
          <dt className="text-caption text-ink-2">{t(label)}</dt>
          <dd className="m-0 font-mono text-lg leading-7 font-semibold text-ink tabular-nums">
            {number(summary[key])}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Incidents({ incidents }: { incidents: Schemas["WorkSummary"]["incidents"] }) {
  const { t } = useTranslation();
  if (incidents.length === 0) return null;
  return (
    <Cluster>
      <span className="text-label font-medium text-ink-2">{t("shift.summary.incidents")}</span>
      {incidents.map((incident) => (
        <Link
          key={incident.id}
          to="/incidents/$code"
          params={{ code: incident.code }}
          className="font-mono text-label"
        >
          {incident.code}
        </Link>
      ))}
    </Cluster>
  );
}

function Items({ rows }: { rows: readonly Schemas["WorkItem"][] }) {
  const { t } = useTranslation();
  if (rows.length === 0) return <EmptyState kind="noData" message={t("shift.summary.empty")} />;
  return (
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
  );
}

function ItemRow({ row }: { row: Schemas["WorkItem"] }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (
    <TableRow className="text-label">
      <TableCell>{t(TYPE_KEYS[row.type] ?? "mobile.eventType.unknown")}</TableCell>
      <TableCell className="font-mono">
        {row.link?.kind === "incident" ? (
          <Link to="/incidents/$code" params={{ code: row.link.code }}>
            {row.link.code}
          </Link>
        ) : (
          (row.code ?? "—")
        )}
      </TableCell>
      <TableCell className="tabular-nums">
        <time dateTime={row.device_time}>{format(row.device_time)}</time>
      </TableCell>
      <TableCell className="font-mono">{row.status}</TableCell>
    </TableRow>
  );
}
