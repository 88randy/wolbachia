import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { PIECE_PAGE_SIZE } from "./use-piece-picker";
import type { PiecePickerState } from "./use-piece-picker";

export function PiecePager({ picker }: { picker: PiecePickerState }) {
  const { t } = useTranslation();
  const previous = {
    disabled: picker.page <= 1,
    onClick: () => {
      picker.setPage(picker.page - 1);
    },
  };
  const next = {
    disabled: picker.page * PIECE_PAGE_SIZE >= (picker.stock.data?.count ?? 0),
    onClick: () => {
      picker.setPage(picker.page + 1);
    },
  };
  return (
    <nav className="flex flex-wrap items-center gap-2" aria-label={t("table.pager.label")}>
      <Button variant="ghost" {...previous}>
        {t("table.pager.previous")}
      </Button>
      <span className="font-mono text-xs tabular-nums">
        {t("allocation.piece.page", { page: picker.page })}
      </span>
      <Button variant="ghost" {...next}>
        {t("table.pager.next")}
      </Button>
    </nav>
  );
}
