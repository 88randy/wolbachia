import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../../ui/InlineNotice";
import type { NewTransfer } from "./use-new-transfer";
export function PreparationFailure({ form }: { form: NewTransfer }) {
  const { t } = useTranslation();
  if (!form.failure) return null;
  return (
    <InlineNotice tone="warning">
      <p>{t(form.failure.key)}</p>
      {form.failure.reasons.map((key) => (
        <p key={key}>{t(key)}</p>
      ))}
    </InlineNotice>
  );
}
