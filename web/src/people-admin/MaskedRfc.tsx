import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { EmptyValue } from "../ui/EmptyValue";
import { nationalIdKeys } from "./national-id";

/** The national ID (RFC) is never shown in a list or quick view: only whether it is on file. */
export function MaskedRfc({ hasRfc, type }: { hasRfc: boolean; type: string }) {
  const { t } = useTranslation();
  const keys = nationalIdKeys(type);
  if (!hasRfc) return <EmptyValue />;
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-ink-2">
      <Lock aria-hidden="true" className="size-3.5 text-warning-fg" />
      <span aria-label={t(keys.hidden)}>{t(keys.mask)}</span>
    </span>
  );
}
