import type { ReactNode } from "react";
import { useDocumentTitle } from "../../shell/use-document-title";
import { PageHeader } from "./PageHeader";
import { PageShell } from "./PageShell";

interface DashboardPageProps {
  title: string;
  description?: ReactNode;
  /** Data cutoff and secondary links, on the title row (`DashboardMeta`). */
  meta?: ReactNode;
  /** One `Toolbar` row: fields, active chips and "Limpiar"; the default filter stays visible. */
  filters?: ReactNode;
  /** Notices, then `FigureRow`, then `ChartSection`s (or a drill-down table). */
  children: ReactNode;
}

/**
 * Template 5, Dashboard: header, one filter row, figures, then each chart with its equivalent
 * table. Drill-down pages use it without figures.
 */
export function DashboardPage({ title, description, meta, filters, children }: DashboardPageProps) {
  useDocumentTitle(title);
  return (
    <PageShell>
      <PageHeader title={title} description={description} actions={meta} />
      {filters}
      {children}
    </PageShell>
  );
}
