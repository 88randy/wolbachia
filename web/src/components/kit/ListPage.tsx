import type { ReactNode } from "react";
import { useDocumentTitle } from "../../shell/use-document-title";
import { PageHeader } from "./PageHeader";
import { PageShell } from "./PageShell";

export interface ListPageProps {
  title: string;
  description?: ReactNode;
  /** The primary action ("Nuevo …") last. */
  actions?: ReactNode;
  /** Saved views with their counts, above the toolbar (e.g. "Mías 3 · Vencidas 1"). */
  views?: ReactNode;
  /** `FilterBar` (search, "Filtros", quick tabs and chips in one row) + `DataTable`. */
  children: ReactNode;
  /** One quiet line under the table (ordering rule, data source). */
  footnote?: ReactNode;
  /** The `QuickView` of the row in `?peek=`. */
  quickView?: ReactNode;
}

/** Template 3 of 4, List: header, views, one toolbar row, the server table and its quick view. */
export function ListPage(props: ListPageProps) {
  const { title, description, actions, views, children, footnote, quickView } = props;
  useDocumentTitle(title);
  return (
    <PageShell>
      <PageHeader title={title} description={description} actions={actions} />
      {views}
      <div className="flex min-w-0 flex-col gap-3">
        {children}
        {footnote && <p className="m-0 text-caption text-ink-2">{footnote}</p>}
      </div>
      {quickView}
    </PageShell>
  );
}
