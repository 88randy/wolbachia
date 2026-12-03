import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import type { MessageKey } from "@wolbachia/i18n";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FactList } from "../components/kit/FactList";
import type { Fact } from "../components/kit/FactList";
import { QuickView, QuickViewPanel } from "../components/kit/QuickView";
import { QuickViewButton } from "../components/kit/QuickViewButton";
import { usePeek } from "../components/kit/use-peek";
import type { DataTableColumn } from "../data-table/table-types";
import { buttonVariants } from "../ui/button-variants";
import { InlineNotice } from "../ui/InlineNotice";
import { Skeleton } from "../ui/Skeleton";

const SKELETON_ROWS = 5;

export interface InventoryPeekSource<Row> {
  /** What the record is ("Lote"), read before its code. */
  kind: string;
  codeOf: (row: Row) => string;
  facts: (row: Row) => Fact[];
  status?: (row: Row) => ReactNode;
  /** Panel title when the peek value is not a human code (an id). */
  title?: (row: Row) => ReactNode;
  /** The full record page (the row is undefined when it is not on this page). */
  record?: (code: string, row: Row | undefined) => LinkProps | undefined;
}

/** Columns the panel header already shows: the code (title) and the status (badge). */
const HEADER_COLUMNS = new Set(["code", "status", "state"]);

/** The row's columns as quick-view facts, without the ones in the panel header. */
export function columnFacts<Row>(
  columns: readonly DataTableColumn<Row>[],
  row: Row,
  t: (key: MessageKey) => string,
): Fact[] {
  return columns
    .filter((column) => !HEADER_COLUMNS.has(column.id))
    .map((column) => {
      const value = column.cell(row);
      return {
        id: column.id,
        label: t(column.headerKey),
        value: value === "" || value == null ? "—" : value,
      };
    });
}

/** Row click and the row's panel button open `?peek=<code>`; the code cell keeps its record link. */
export function usePeekRows<Row>(codeOf: (row: Row) => string) {
  const peek = usePeek();
  return {
    rowLink: (row: Row) => peek.linkFor(codeOf(row)),
    rowActions: (row: Row) => <QuickViewButton code={codeOf(row)} />,
  };
}

function OpenRecord({ link }: { link: LinkProps }) {
  const { t } = useTranslation();
  return (
    <Link {...link} className={buttonVariants({ variant: "primary" })}>
      {t("kit.quickView.openRecord")}
    </Link>
  );
}

function PeekPending({ isLoading }: { isLoading: boolean }) {
  const { t } = useTranslation();
  if (!isLoading) return <InlineNotice>{t("kit.quickView.notOnPage")}</InlineNotice>;
  return (
    <div className="flex flex-col gap-3" role="status" aria-label={t("states.loading.label")}>
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton key={index} />
      ))}
    </div>
  );
}

interface InventoryQuickViewProps<Row> {
  source: InventoryPeekSource<Row>;
  rows: readonly Row[];
  isLoading: boolean;
}

/** The quick view of an inventory list: the row's facts, status and a link to its record. */
export function InventoryQuickView<Row>({ source, rows, isLoading }: InventoryQuickViewProps<Row>) {
  return (
    <QuickView kind={source.kind}>
      {(code) => {
        const row = rows.find((candidate) => source.codeOf(candidate) === code);
        const link = source.record?.(code, row);
        return (
          <QuickViewPanel
            title={row && source.title?.(row)}
            status={row && source.status?.(row)}
            actions={link && <OpenRecord link={link} />}
          >
            {row ? <FactList facts={source.facts(row)} /> : <PeekPending isLoading={isLoading} />}
          </QuickViewPanel>
        );
      }}
    </QuickView>
  );
}
