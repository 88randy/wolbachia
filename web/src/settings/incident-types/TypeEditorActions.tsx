import { useTranslation } from "react-i18next";
import { useFormSheetClose } from "../../components/kit/FormSheet";
import { Button } from "../../ui/Button";
import { TypeHistory } from "./TypeHistory";
import { isConfiguredType } from "./incident-types-query";
import type { EditorFormProps } from "./TypeEditorForm";
export function TypeEditorActions({ controller, scope, item, canSave, onClose }: EditorFormProps) {
  const { t } = useTranslation();
  const close = useFormSheetClose(onClose);
  return (
    <>
      <Button variant="secondary" onClick={close}>
        {t("common.actions.close")}
      </Button>
      <Button type="submit" loading={controller.writer.isBusy} aria-disabled={!canSave}>
        {t("incidentTypes.form.save")}
      </Button>
      {isConfiguredType(item) && <TypeHistory scope={scope} item={item} />}
    </>
  );
}
