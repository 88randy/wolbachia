import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "../../ui/button-variants";
import { InlineNotice } from "../../ui/InlineNotice";
import { Skeleton } from "../../ui/Skeleton";
import { FactList } from "./FactList";
import type { Fact } from "./FactList";
import { QuickView, QuickViewPanel } from "./QuickView";

export interface RowQuickViewProps<Row> {
  /** What the record is ("Moto"), read before the code. */
  kind: ReactNode;
  /** Rows of the current page; the panel shows the one whose `codeOf` is in `?peek=`. */
  rows: readonly Row[];
  codeOf: (row: Row) => string;
  isLoading: boolean;
  facts: (row: Row) => readonly Fact[];
  status?: (row: Row) => ReactNode;
  /** Panel title when the peek value is not a human code (an id): e.g. the row's point code. */
  title?: (row: Row) => ReactNode;
  /** The full record page ("Abrir registro"); omitted when the record has no page. */
  record?: (code: string) => Pick<LinkProps, "to" | "params" | "search">;
  /** At most one quick action, before "Abrir registro". */
  action?: (row: Row) => ReactNode;
}

function PeekSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3" role="status" aria-label={t("states.loading.label")}>
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} />
      ))}
    </div>
  );
}

function OpenRecord({ link }: { link: Pick<LinkProps, "to" | "params" | "search"> }) {
  const { t } = useTranslation();
  return (
    <Link {...link} className={buttonVariants({ variant: "primary" })}>
      {t("kit.quickView.openRecord")}
    </Link>
  );
}

function PeekBody<Row>({
  row,
  isLoading,
  facts,
}: {
  row?: Row;
  isLoading: boolean;
  facts: RowQuickViewProps<Row>["facts"];
}) {
  const { t } = useTranslation();
  if (row) return <FactList facts={facts(row)} />;
  if (isLoading) return <PeekSkeleton />;
  return <InlineNotice>{t("kit.quickView.notOnPage")}</InlineNotice>;
}

function PeekActions<Row>({
  row,
  code,
  record,
  action,
}: { row?: Row; code: string } & Pick<RowQuickViewProps<Row>, "record" | "action">) {
  return (
    <>
      {row && action?.(row)}
      {record && <OpenRecord link={record(code)} />}
    </>
  );
}

function Peek<Row>(props: RowQuickViewProps<Row> & { code: string }) {
  const { rows, codeOf, status, title, record, action, code } = props;
  const row = rows.find((item) => codeOf(item) === code);
  const hasActions = record !== undefined || action !== undefined;
  return (
    <QuickViewPanel
      title={row && title?.(row)}
      status={row && status?.(row)}
      actions={hasActions ? <PeekActions {...{ row, code, record, action }} /> : undefined}
    >
      <PeekBody row={row} isLoading={props.isLoading} facts={props.facts} />
    </QuickViewPanel>
  );
}

/**
 * A `QuickView` fed by the rows already on the page (no extra request): facts, status and
 * "Abrir registro". A `?peek=` value that is not on the page says so; the list stays usable.
 */
export function RowQuickView<Row>(props: RowQuickViewProps<Row>) {
  return <QuickView kind={props.kind}>{(code) => <Peek {...props} code={code} />}</QuickView>;
}
