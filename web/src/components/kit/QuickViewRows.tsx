import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../ui/InlineNotice";
import { Skeleton } from "../../ui/Skeleton";
import { QuickView, QuickViewPanel } from "./QuickView";

const SKELETON_ROWS = 5;

/** What the quick view shows for one row of the page. */
export interface RowPeek {
  /** The panel title when the `?peek=` value is not a human code (e.g. a user id). */
  title?: ReactNode;
  status?: ReactNode;
  description?: ReactNode;
  /** Facts (`FactList`) and the latest activity. */
  content: ReactNode;
  /** "Open record" and at most one quick action. */
  actions?: ReactNode;
}

interface QuickViewRowsProps<Row> {
  kind: ReactNode;
  /** The rows of the visible page: the quick view reads the record from them, no extra fetch. */
  rows?: readonly Row[] | undefined;
  codeOf: (row: Row) => string;
  isLoading: boolean;
  children: (row: Row) => RowPeek;
}

function PeekPlaceholder({ isLoading }: { isLoading: boolean }) {
  const { t } = useTranslation();
  return (
    <QuickViewPanel>
      {isLoading ? (
        <div className="flex flex-col gap-3" role="status" aria-label={t("states.loading.label")}>
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <Skeleton key={index} />
          ))}
        </div>
      ) : (
        <InlineNotice>{t("kit.quickView.notOnPage")}</InlineNotice>
      )}
    </QuickViewPanel>
  );
}

/**
 * A list's `QuickView` fed by the rows of its page: the row in `?peek=<code>` renders its facts;
 * while the page loads a skeleton, and a code that is not on the page says so.
 */
export function QuickViewRows<Row>({
  kind,
  rows,
  codeOf,
  isLoading,
  children,
}: QuickViewRowsProps<Row>) {
  return (
    <QuickView kind={kind}>
      {(code) => {
        const row = rows?.find((candidate) => codeOf(candidate) === code);
        if (row === undefined) return <PeekPlaceholder isLoading={isLoading} />;
        const peek = children(row);
        return (
          <QuickViewPanel
            title={peek.title}
            status={peek.status}
            description={peek.description}
            actions={peek.actions}
          >
            <div className="flex flex-col gap-5">{peek.content}</div>
          </QuickViewPanel>
        );
      }}
    </QuickView>
  );
}
