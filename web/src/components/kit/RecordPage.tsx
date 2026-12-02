import type { ReactNode } from "react";
import { useDocumentTitle } from "../../shell/use-document-title";
import { PageShell } from "./PageShell";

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
  /** Main column: the record's work surface (map, table, related records). */
  children: ReactNode;
  /** Right rail: facts and history. Moves below the main column when the page is narrow. */
  rail: ReactNode;
}

/**
 * Template 4 of 4, Record: header (kind, code, status, actions), then a main column and a right
 * rail. The shell breadcrumb is the way back, so the template has no back link of its own.
 */
export function RecordPage(props: RecordPageProps) {
  const { code, kind, status, subtitle, actions, notices, children, rail } = props;
  useDocumentTitle(code);
  return (
    <PageShell>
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
      {notices}
      <div className="@container">
        <div className="grid min-w-0 items-start gap-6 @4xl:grid-cols-[minmax(0,1fr)_20rem] @6xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="flex min-w-0 flex-col gap-6">{children}</div>
          <aside className="flex min-w-0 flex-col gap-6">{rail}</aside>
        </div>
      </div>
    </PageShell>
  );
}
