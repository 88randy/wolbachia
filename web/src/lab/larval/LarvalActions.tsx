import { useTranslation } from "react-i18next";
import { useCan } from "../../session/use-can";
import { LarvalCreateSheet } from "./LarvalCreateSheet";
import { LarvalModuleSheet } from "./LarvalModuleSheet";
import { LARVAL_CREATE, LARVAL_MODULE_ENABLE } from "./larval-query";

/** Header actions of W42: shown by permission, blocked with the reason while the module is off. */
export function LarvalActions({ isModuleOff }: { isModuleOff: boolean }) {
  const { t } = useTranslation();
  const can = useCan();
  return (
    <>
      {can(LARVAL_MODULE_ENABLE) && <LarvalModuleSheet />}
      {can(LARVAL_CREATE) && (
        <LarvalCreateSheet blockedReason={isModuleOff ? t("larval.form.moduleOff") : undefined} />
      )}
    </>
  );
}
