import type { ReactNode } from "react";
import { useDocumentTitle } from "../../shell/use-document-title";
import { cn } from "@/lib/utils";
import { PageShell } from "./PageShell";

// A rail whose slots render nothing (no history yet) gives its width back to the main column.
const RAIL_COLUMNS =
  "@4xl:grid-cols-[minmax(0,1fr)_20rem] @6xl:grid-cols-[minmax(0,1fr)_24rem] has-[>aside:empty]:grid-cols-1";

export interface RecordPageProps {
  /** Human code of the record (e.g. "JOR-0273"): the page title. */
  code: string;
  /** What the record is ("Revisar jornada"), shown above the code. */
  kind: ReactNode;
  /** `<StatusBadge>` from the shared status registry. */
  status?: ReactNode;
  /** One line under the title: who, where, when. */
  subtitle?: ReactNode;
  /** The primary action last (rightmost) and at most two secondary ones. */
  actions?: ReactNode;
  /** Persistent conditions (blockers, refreshing) between header and body. */
  notices?: ReactNode;
  /** Main column: the record's work surface (map, table, summary). */
  children: ReactNode;
  /** Main column, after the work surface: the records linked to this one (tables of codes). */
  related?: ReactNode;
  /** Right rail: the record's facts (`FactList`). Moves below the main column when narrow. */
  rail?: ReactNode;
  /** Right rail, after the facts: what happened to the record (`Timeline` in a `Section`). */
  history?: ReactNode;
}

type RecordHeaderProps = Pick<RecordPageProps, "code" | "kind" | "status" | "subtitle" | "actions">;

function RecordHeader({ code, kind, status, subtitle, actions }: RecordHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="m-0 text-label font-medium text-ink-2">{kind}</p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="m-0 font-mono text-2xl leading-8 font-semibold tracking-tight text-ink">
            {code}
          </h1>
          {status}
        </div>
        {subtitle && <p className="m-0 text-label text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/**
 * Template 4 of 4, Record: header (kind, code, status, actions), then a main column (work surface,
 * then related records) and a right rail (facts, then history); without rail content the main
 * column takes the full width (work tools such as the W23 map editor). The shell breadcrumb is the way
 * back, so the template has no back link of its own.
 */
export function RecordPage(props: RecordPageProps) {
  const { code, kind, status, subtitle, actions, notices, children, related, rail, history } =
    props;
  useDocumentTitle(code);
  const hasRail = Boolean(rail) || Boolean(history);
  return (
    <PageShell>
      <RecordHeader {...{ code, kind, status, subtitle, actions }} />
      {notices}
      <div className="@container">
        <div className={cn("grid min-w-0 items-start gap-6", hasRail && RAIL_COLUMNS)}>
          <div className="flex min-w-0 flex-col gap-6">
            {children}
            {related}
          </div>
          {hasRail && (
            <aside className="flex min-w-0 flex-col gap-6 empty:hidden">
              {rail}
              {history}
            </aside>
          )}
        </div>
      </div>
    </PageShell>
  );
}
