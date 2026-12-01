import type { Schemas } from "@wolbachia/api-client";
import { useLanguage } from "../../i18n/use-language";

/** Transfer-scoped labels include custom reasons without requiring catalog permissions. */
export function TransferSourceVoidReason({
  source,
}: {
  source: Schemas["TransferSourceLifecycle"];
}) {
  const { language } = useLanguage();
  const reasonLabel =
    (language === "en" && source.void_reason_label_en?.trim()) ||
    source.void_reason_label_es?.trim() ||
    source.void_reason_code;
  return (
    <>
      {reasonLabel && <p>{reasonLabel}</p>}
      {source.void_reason && <p>{source.void_reason}</p>}
    </>
  );
}
