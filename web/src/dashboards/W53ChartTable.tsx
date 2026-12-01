import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/Button";
import { ScrollRegion } from "../ui/ScrollRegion";
import { W53BlockTable } from "./W53BlockTable";
import type { W53Block } from "./w53-query";
import { useW53TableDisclosure } from "./use-w53-table-disclosure";

export function W53ChartTable({ blocks }: { blocks: readonly W53Block[] }) {
  const { t } = useTranslation();
  const { isOpen, toggle } = useW53TableDisclosure();
  const id = useId();
  return (
    <div className="border-t border-line pt-3">
      <Button variant="tertiary" aria-expanded={isOpen} aria-controls={id} onClick={toggle}>
        {t(isOpen ? "analytics.chart.hideTable" : "analytics.chart.showTable")}
      </Button>
      <div id={id} hidden={!isOpen}>
        {isOpen && (
          <ScrollRegion
            label={t("analytics.w53.blocksTitle")}
            className="mt-2 overflow-x-auto rounded-xl border border-line"
          >
            <W53BlockTable blocks={blocks} />
          </ScrollRegion>
        )}
      </div>
    </div>
  );
}
