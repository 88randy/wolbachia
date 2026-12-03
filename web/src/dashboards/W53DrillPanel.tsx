import { useTranslation } from "react-i18next";
import { QuickView, QuickViewPanel } from "@/components/kit/QuickView";
import { DrillBreadcrumb } from "./DrillBreadcrumb";
import { W53BlockContent } from "./W53BlockContent";
import { useDrillContext } from "./use-drill-context";

function W53DrillBody() {
  const context = useDrillContext();
  return (
    <QuickViewPanel description={context.week}>
      <div className="flex flex-col gap-4">
        <DrillBreadcrumb week={context.week} />
        <W53BlockContent context={context} />
      </div>
    </QuickViewPanel>
  );
}

/**
 * The block drill-down beside the dashboard (`?peek=<block code>`): points, then readings, then
 * the reading with its bag, step by step in the URL; the dashboard keeps its filters.
 */
export function W53DrillPanel() {
  const { t } = useTranslation();
  return <QuickView kind={t("analytics.w53.block")}>{() => <W53DrillBody />}</QuickView>;
}
