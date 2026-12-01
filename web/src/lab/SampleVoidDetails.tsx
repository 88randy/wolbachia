import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../format/use-format-date-time";
import { StatusPill } from "../ui/StatusPill";
import { useVoidReasonLabel } from "../void/use-void-reason-label";
import type { SampleRow } from "./lab-lists";

/** Retained source-void facts; a missing author name never triggers a person lookup. */
export function SampleVoidDetails({ sample }: { sample: SampleRow }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const labelOf = useVoidReasonLabel();
  const code = sample.void_reason_code;
  const reason = code && code !== "other" ? labelOf(code) : sample.void_reason;
  return (
    <span className="flex min-w-0 flex-col gap-1 text-xs font-normal text-ink-2 [overflow-wrap:anywhere]">
      <StatusPill tone="neutral">{t("table.voided.badge")}</StatusPill>
      {reason && <span>{t("table.voided.reason", { reason })}</span>}
      {code && code !== "other" && sample.void_reason && <span>{sample.void_reason}</span>}
      {sample.voided_by_name && (
        <span>{t("table.voided.author", { author: sample.voided_by_name })}</span>
      )}
      {sample.voided_at && (
        <time dateTime={sample.voided_at}>
          {t("table.voided.when", { when: format(sample.voided_at) })}
        </time>
      )}
    </span>
  );
}
