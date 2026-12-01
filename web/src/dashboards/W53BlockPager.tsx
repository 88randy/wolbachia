import { useTranslation } from "react-i18next";
import { Button } from "../ui/Button";
import type { W53Dashboard } from "./w53-query";

interface W53BlockPagerProps {
  blocks: W53Dashboard["blocks"];
  page: number;
  onPage: (page: number) => void;
}

export function W53BlockPager({ blocks, page, onPage }: W53BlockPagerProps) {
  const { t } = useTranslation();
  if (blocks.next === null && blocks.previous === null) return null;
  return (
    <nav aria-label={t("table.pager.label")} className="mt-4 flex items-center justify-end gap-3">
      <Button
        variant="secondary"
        aria-disabled={blocks.previous === null}
        onClick={() => {
          if (blocks.previous !== null) onPage(page - 1);
        }}
      >
        {t("table.pager.previous")}
      </Button>
      <span className="text-sm tabular-nums" aria-live="polite">
        {t("analytics.w53.page", { page })}
      </span>
      <Button
        variant="secondary"
        aria-disabled={blocks.next === null}
        onClick={() => {
          if (blocks.next !== null) onPage(page + 1);
        }}
      >
        {t("table.pager.next")}
      </Button>
    </nav>
  );
}
