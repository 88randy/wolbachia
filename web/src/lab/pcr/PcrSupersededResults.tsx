import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { outcomeKey, targetKey } from "./pcr-status";

type PcrResult = Schemas["PcrResult"];

/** Results that are no longer current stay visible, struck, with who replaced or voided them. */
export function PcrSupersededResults({ results }: { results: readonly PcrResult[] }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  if (results.length === 0) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 border-t border-line px-5 py-3 text-caption text-ink-2">
      {results.map((row) => (
        <li key={row.id}>
          <span className="line-through">
            {row.sample_code} · {t(targetKey(row.target))} · {t(outcomeKey(row.outcome))}
          </span>{" "}
          <strong>{t(row.voided ? "status.label.voided" : "pcr.detail.replaced")}</strong> ·{" "}
          {row.author_name} · {format(row.created_at)}
          {row.void_reason && <> · {t("pcr.detail.reasonLabel", { reason: row.void_reason })}</>}
        </li>
      ))}
    </ul>
  );
}
