import { useT } from "../../i18n/I18nProvider.tsx";
import { ShiftField } from "../shift-open/ShiftField.tsx";
import { needsOther } from "./domain.ts";
import type { CaptureProps } from "./model.ts";

/** The free text of an "Other" catalog answer; nothing when the answer is not "Other". */
export function OtherTextField({ model, draft }: CaptureProps) {
  const t = useT();
  if (!needsOther(draft)) return null;
  return (
    <ShiftField
      label={t("field.capture.other")}
      disabled={model.isBusy}
      value={draft.otherText}
      onChange={(otherText) => {
        model.edit({ otherText }, draft.eventId);
      }}
    />
  );
}
