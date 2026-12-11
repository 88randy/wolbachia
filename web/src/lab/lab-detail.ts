import type { ReactNode } from "react";

/** A lab row as the list's `QuickView` shows it (`?peek=<code>`). */
export interface LabDetail {
  /** The panel title when the `?peek=` value is not a human code (e.g. a UUID). */
  title?: ReactNode;
  description?: string;
  status?: ReactNode;
  content: ReactNode;
}

/** What a lab list's rows are (the panel's kind line) and how one row reads in the panel. */
export interface LabDetailSource<Row> {
  kind: string;
  /** Human code of the row: the `?peek=` value and the panel title. */
  codeOf: (row: Row) => string;
  of: (row: Row) => LabDetail;
}
