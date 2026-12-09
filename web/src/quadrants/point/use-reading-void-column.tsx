import { useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useCan } from "../../session/use-can";
import { Button } from "../../ui/Button";
import type { HistoryRow } from "./point-history";
import { ReadingVoidDialog } from "./ReadingVoidDialog";

function VoidAction({ row, onVoid }: { row: HistoryRow; onVoid: (row: HistoryRow) => void }) {
  const { t } = useTranslation();
  if (row.kind !== "check" || row.voided !== null) return null;
  return (
    <Button
      variant="tertiary"
      size="sm"
      className="whitespace-nowrap"
      aria-label={t("pointPage.reading.void")}
      onClick={() => {
        onVoid(row);
      }}
    >
      {t("pointPage.reading.voidShort")}
    </Button>
  );
}

/**
 * "Void reading" on the checks of the history, for who holds `reading.void` (#431). Without the
 * permission there is no column. A voided check keeps its row (struck through) and has no action.
 */
export function useReadingVoidColumn(): {
  columns: CardTableColumn<HistoryRow>[];
  dialog: ReactNode;
} {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const canVoid = useCan()("reading.void");
  const [voiding, setVoiding] = useState<HistoryRow>();
  const column: CardTableColumn<HistoryRow> = {
    id: "actions",
    header: <span className="sr-only">{t("pointPage.history.actions")}</span>,
    fit: "nowrap",
    cell: (row) => <VoidAction row={row} onVoid={setVoiding} />,
  };
  const close = () => {
    setVoiding(undefined);
  };
  const dialog = voiding && (
    <ReadingVoidDialog
      readingId={voiding.id}
      record={t("pointPage.reading.voidRecord", {
        code: voiding.ovitrapCode ?? voiding.id,
        date: format(voiding.at),
      })}
      onClose={close}
    />
  );
  return { columns: canVoid ? [column] : [], dialog };
}
