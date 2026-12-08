import { useTranslation } from "react-i18next";
import { useCan } from "../../session/use-can";
import { Button } from "../../ui/Button";
import { Tooltip } from "../../ui/Tooltip";
import { LARVAL_VOID } from "./larval-query";
import type { LarvalSurvey } from "./larval-query";

interface Props {
  row: LarvalSurvey;
  isModuleOff: boolean;
  onVoid: (row: LarvalSurvey) => void;
}

/** "Anular": hidden without the permission; with the module off it stays focusable and says why. */
export function LarvalVoidButton({ row, isModuleOff, onVoid }: Props) {
  const { t } = useTranslation();
  const canVoid = useCan()(LARVAL_VOID);
  if (!canVoid) return null;
  const button = (
    <Button
      variant="tertiary"
      size="sm"
      aria-disabled={isModuleOff || undefined}
      onClick={() => {
        if (!isModuleOff) onVoid(row);
      }}
    >
      {t("larval.void.action")}
    </Button>
  );
  return isModuleOff ? <Tooltip content={t("larval.void.moduleOff")}>{button}</Tooltip> : button;
}
