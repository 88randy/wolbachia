import { STATUS_REGISTRY } from "@wolbachia/i18n";
import { StatusBadge } from "@/components/kit/StatusBadge";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { useFormatCalendarDate } from "../format/use-formatters";
import { InlineNotice } from "../ui/InlineNotice";
import { StatusPill } from "../ui/StatusPill";
import { ScrollRegion } from "../ui/ScrollRegion";
import type { RiskImport } from "./use-risk-import";
import { weekNumberOf } from "./week-dates";

const KNOWN_ERRORS = [
  "invalid_columns",
  "invalid_row",
  "unsafe_cell",
  "invalid_block_code",
  "invalid_category",
  "invalid_protocol",
  "duplicate_block",
  "block_inaccessible",
  "invalid_utf8",
  "invalid_csv",
  "empty_import",
  "file_too_large",
  "too_many_rows",
] as const;

function ImportErrors({ flow }: { flow: RiskImport }) {
  const { t } = useTranslation();
  if (flow.errors.length === 0) return null;
  return (
    <InlineNotice tone="critical">
      <p className="font-semibold">
        {t("scheduling.import.errorsTitle", { count: flow.errors.length })}
      </p>
      <ul className="mt-1 mb-0 pl-5">
        {flow.errors.slice(0, 20).map((error, index) => (
          <li key={`${String(error.row ?? 0)}-${error.code}-${String(index)}`}>
            {error.row ? t("scheduling.import.errorRow", { row: error.row }) : ""}{" "}
            {error.block_code}{" "}
            {t(
              `scheduling.import.error.${(KNOWN_ERRORS as readonly string[]).includes(error.code) ? error.code : "unknown"}` as MessageKey,
            )}
          </li>
        ))}
      </ul>
    </InlineNotice>
  );
}

function ImportSummary({ flow }: { flow: RiskImport }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-surface-muted p-4">
      <p className="m-0 text-sm font-semibold text-ink">
        {t("scheduling.import.summary", { count: flow.rows.length })}
      </p>
      <p className="m-0 flex flex-wrap items-center gap-2">
        {(["high", "medium", "low"] as const).map((risk) => (
          <StatusPill key={risk} tone={STATUS_REGISTRY.risk[risk].tone}>
            {t(`scheduling.risk.${risk}`)}:{" "}
            {flow.rows.filter((row) => row.category === risk).length}
          </StatusPill>
        ))}
      </p>
      <p className="m-0 text-label text-ink-2">
        {t("scheduling.import.willDo", {
          week: weekNumberOf(flow.targetWeek, flow.convention),
        })}
      </p>
    </div>
  );
}

function ImportHead() {
  const { t } = useTranslation();
  const heads = [
    "scheduling.risk.block",
    "scheduling.risk.category",
    "scheduling.risk.protocol",
  ] as const;
  return (
    <thead className="sticky top-0 bg-surface-muted">
      <tr>
        {heads.map((key) => (
          <th
            key={key}
            scope="col"
            className="px-3 py-2 text-left text-xs font-semibold text-ink-2"
          >
            {t(key)}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function ImportTable({ flow }: { flow: RiskImport }) {
  const { t } = useTranslation();
  return (
    <ScrollRegion
      className="max-h-80 overflow-auto rounded-xl border border-line"
      label={t("scheduling.import.step3")}
    >
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{t("scheduling.import.step3")}</caption>
        <ImportHead />
        <tbody>
          {flow.rows.map((row) => (
            <tr key={row.block_code} className="border-t border-line">
              <td className="px-3 py-2 font-medium">{row.block_code}</td>
              <td className="px-3 py-2">
                <StatusBadge domain="risk" state={row.category} />
              </td>
              <td className="px-3 py-2 text-ink-2">{row.protocol || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollRegion>
  );
}

/** What would change, row by row, before anything is applied. Rows with problems block applying. */
export function RiskImportPreviewStep({ flow }: { flow: RiskImport }) {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  return (
    <div className="flex flex-col gap-4">
      {!flow.isValid && (
        <InlineNotice tone="critical">
          <p>{t("scheduling.import.invalidPreview")}</p>
        </InlineNotice>
      )}
      {flow.preview && (
        <p className="m-0 break-all text-sm text-ink-2" aria-live="polite">
          {t("scheduling.import.previewProvenance", {
            id: flow.preview.id,
            revision: flow.preview.revision,
            day: formatDay(flow.targetWeek),
          })}
        </p>
      )}
      <ImportErrors flow={flow} />
      {flow.rows.length > 0 && (
        <>
          <ImportSummary flow={flow} />
          <ImportTable flow={flow} />
        </>
      )}
    </div>
  );
}
