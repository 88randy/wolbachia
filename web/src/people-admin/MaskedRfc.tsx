import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { EmptyValue } from "../ui/EmptyValue";

/** The RFC is never shown in a list or quick view: only whether it is on file (masked). */
export function MaskedRfc({ hasRfc }: { hasRfc: boolean }) {
  const { t } = useTranslation();
  if (!hasRfc) return <EmptyValue />;
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-ink-2">
      <Lock aria-hidden="true" className="size-3.5 text-warning-fg" />
      <span aria-label={t("users.rfc.hidden")}>{t("users.rfc.mask")}</span>
    </span>
  );
}
