import type { ReactNode } from "react";
import { useDocumentTitle } from "../../shell/use-document-title";
import { PageHeader } from "./PageHeader";
import { PageShell } from "./PageShell";

export interface AreaHomeProps {
  title: string;
  description?: ReactNode;
  /** Scan/search and settings of the area: they share the header row with the title. */
  commandBar?: ReactNode;
  /** `StatusStrip`: where things are now, with the exception badges on their stage. */
  strip: ReactNode;
  /** The compact `Inbox` of pending work. */
  children: ReactNode;
  /** At most one side card (setup, shortcuts). Without it the inbox takes the full width. */
  aside?: ReactNode;
}

/**
 * Template 2 of 4, Area home: header, command bar, status strip, pending inbox. Settings and the
 * public portal use the index variant instead (a list of sections with their status, no inbox).
 */
export function AreaHome(props: AreaHomeProps) {
  const { title, description, commandBar, strip, children, aside } = props;
  useDocumentTitle(title);
  return (
    <PageShell>
      <PageHeader title={title} description={description} actions={commandBar} />
      {strip}
      <div className="@container min-w-0">
        <div
          className={
            aside ? "grid min-w-0 gap-6 @5xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : "min-w-0"
          }
        >
          {children}
          {aside}
        </div>
      </div>
    </PageShell>
  );
}
