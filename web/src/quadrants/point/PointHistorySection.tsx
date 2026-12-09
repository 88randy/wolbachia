import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { Section } from "../../components/kit/Section";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { EmptyValue } from "../../ui/EmptyValue";
import { InlineNotice } from "../../ui/InlineNotice";
import { Switch } from "../../ui/Switch";
import { buildHistory } from "./point-history";
import type { EggsAnswer, HistoryRow } from "./point-history";
import { POINT_PAGE_SIZE } from "./point-query";
import type { PointPageData } from "./use-point-page";
import { Struck } from "./Struck";
import { useReadingVoidColumn } from "./use-reading-void-column";
import { VoidedMark } from "./VoidedMark";

const EGGS: Record<EggsAnswer, MessageKey> = {
  yes: "lab.yes",
  no: "lab.no",
  noPaddle: "labTrace.fact.noPaddle",
};

const struck = (row: HistoryRow, value: ReactNode) => (
  <Struck isVoided={row.voided !== null}>{value}</Struck>
);

function WhatCell({ row }: { row: HistoryRow }) {
  const { t } = useTranslation();
  const what = t(`pointPage.event.${row.kind}` as MessageKey, {
    code: row.ovitrapCode ?? "—",
    next: row.nextCode ?? "—",
  });
  return (
    <>
      {struck(row, what)}
      {row.voided && <VoidedMark reason={row.voided.reason} />}
    </>
  );
}

function useHistoryColumns(): CardTableColumn<HistoryRow>[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const eggs = (row: HistoryRow) => (row.eggs ? t(EGGS[row.eggs]) : <EmptyValue />);
  return [
    {
      id: "when",
      header: t("pointPage.history.when"),
      fit: "nowrap",
      cell: (row) => struck(row, <time dateTime={row.at}>{format(row.at)}</time>),
    },
    { id: "what", header: t("pointPage.history.what"), cell: (row) => <WhatCell row={row} /> },
    {
      id: "who",
      header: t("pointPage.history.who"),
      cell: (row) => struck(row, row.by ?? <EmptyValue />),
    },
    { id: "eggs", header: t("pointPage.history.eggs"), cell: (row) => struck(row, eggs(row)) },
  ];
}

function useHistoryRows(data: PointPageData, showVoided: boolean) {
  const all = buildHistory(
    data.lifecycle.data?.entries ?? [],
    data.readings.data?.results ?? [],
    data.ovitraps.data?.results ?? [],
  );
  return {
    rows: showVoided ? all : all.filter((row) => row.voided === null),
    isLoading: [data.ovitraps, data.readings, data.lifecycle].some((read) => read.isLoading),
    isCut: Boolean(data.readings.data?.next),
  };
}

function CutNotice() {
  const { t } = useTranslation();
  return (
    <div className="px-5 py-4">
      <InlineNotice tone="info">
        {t("pointPage.history.more", { count: POINT_PAGE_SIZE })}
      </InlineNotice>
    </div>
  );
}

interface Props {
  data: PointPageData;
  showVoided: boolean;
  onShowVoided: (isOn: boolean) => void;
}

/** Placements, checks, replacements, relocations and removals of the point, newest first. */
export function PointHistorySection({ data, showVoided, onShowVoided }: Props) {
  const { t } = useTranslation();
  const voidColumn = useReadingVoidColumn();
  const columns = [...useHistoryColumns(), ...voidColumn.columns];
  const { rows, isLoading, isCut } = useHistoryRows(data, showVoided);
  const toggle = (
    <Switch label={t("pointPage.history.showVoided")} isOn={showVoided} onChange={onShowVoided} />
  );
  return (
    <Section title={t("pointPage.history.title")} actions={toggle} inset="flush">
      {rows.length === 0 && !isLoading ? (
        <p className="m-0 px-5 py-4 text-label text-ink-2">{t("pointPage.history.empty")}</p>
      ) : (
        <CardTable
          label={t("pointPage.history.title")}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
        />
      )}
      {isCut && <CutNotice />}
      {voidColumn.dialog}
    </Section>
  );
}
