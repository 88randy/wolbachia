import { useTranslation } from "react-i18next";
import type { SampleRow } from "../../lab/lab-lists";
import { StatusPill } from "../../ui/StatusPill";

export function W54SampleCode({ sample }: { sample: SampleRow }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={sample.voided ? "line-through" : undefined}>{sample.code}</span>
      {sample.voided && <StatusPill tone="neutral">{t("table.voided.badge")}</StatusPill>}
    </span>
  );
}
