import { useTranslation } from "react-i18next";
import { DrillFrame } from "./DrillFrame";
import { W53BlockContent } from "./W53BlockContent";
import { useDrillContext } from "./use-drill-context";

/** W53: a human-code block route, with point/reading selection and paging in the URL. */
export function W53BlockPage() {
  const { t } = useTranslation();
  const context = useDrillContext();
  return (
    <DrillFrame
      title={t("analytics.w53.pointsTitle", { block: context.blockCode })}
      week={context.week}
    >
      <W53BlockContent context={context} />
    </DrillFrame>
  );
}
