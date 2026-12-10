import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { ScrollRegion } from "../../ui/ScrollRegion";
import type { QuadrantImport } from "./use-quadrant-import";

const FEATURE_ERRORS = {
  geometry_invalid: "mapEditor.import.errorGeometry",
  geometry_antimeridian: "mapEditor.import.errorAntimeridian",
  geometry_3d: "mapEditor.import.error3d",
  geometry_multipart: "mapEditor.import.errorMultipart",
  geometry_type_unsupported: "mapEditor.import.errorType",
  quadrant_code_invalid: "mapEditor.import.errorCode",
  quadrant_code_duplicate: "mapEditor.import.errorDuplicate",
  quadrant_overlap: "mapEditor.import.errorOverlap",
} as const satisfies Record<string, MessageKey>;

const HEADERS = [
  "mapEditor.import.columnFeature",
  "mapEditor.import.columnCode",
  "mapEditor.import.columnOutcome",
  "mapEditor.import.columnReason",
] as const;

type Feature = QuadrantImport["features"][number];

function errorKey(code: string): MessageKey {
  return code in FEATURE_ERRORS
    ? FEATURE_ERRORS[code as keyof typeof FEATURE_ERRORS]
    : "mapEditor.import.errorUnknown";
}

function otherCode(row: Feature): string {
  const value = row.params["other_code"];
  return typeof value === "string" ? value : "";
}

function ResultRow({ row }: { row: Feature }) {
  const { t } = useTranslation();
  return (
    <tr className="border-t border-line">
      <td className="px-3 py-2 text-right tabular-nums">{row.index + 1}</td>
      <td className="px-3 py-2 font-medium">{row.code || "—"}</td>
      <td className="px-3 py-2">
        <StatusBadge domain="quadrantImportFeature" state={row.outcome} />
      </td>
      <td className="px-3 py-2 text-ink-2">
        {row.error_code ? t(errorKey(row.error_code), { code: otherCode(row) }) : "—"}
      </td>
    </tr>
  );
}

function ResultsHead() {
  const { t } = useTranslation();
  return (
    <thead className="sticky top-0 bg-surface-muted">
      <tr>
        {HEADERS.map((key, index) => (
          <th
            key={key}
            scope="col"
            className={`px-3 py-2 text-xs font-semibold text-ink-2 ${index === 0 ? "text-right" : "text-left"}`}
          >
            {t(key)}
          </th>
        ))}
      </tr>
    </thead>
  );
}

/** The map's equivalent table: one row per feature, in file order, with its outcome and reason. */
export function ImportResultsTable({ features }: { features: readonly Feature[] }) {
  const { t } = useTranslation();
  return (
    <ScrollRegion
      className="max-h-96 overflow-auto rounded-xl border border-line"
      label={t("mapEditor.import.tableLabel")}
    >
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{t("mapEditor.import.tableLabel")}</caption>
        <ResultsHead />
        <tbody>
          {features.map((row) => (
            <ResultRow key={row.index} row={row} />
          ))}
        </tbody>
      </table>
    </ScrollRegion>
  );
}
