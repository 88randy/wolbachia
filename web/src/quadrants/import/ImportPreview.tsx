import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../ui/InlineNotice";
import { MapBoundary } from "../geography/MapBoundary";
import styles from "../geography/geography.module.css";
import { ImportResultsTable } from "./ImportResultsTable";
import type { QuadrantImport } from "./use-quadrant-import";

const ImportPreviewMap = lazy(() => import("./ImportPreviewMap"));

function OutcomeLegend() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-1 text-caption text-ink-2 [&_p]:m-0">
      <p>
        <span className={styles["solid"]} aria-hidden="true" />
        {t("mapEditor.import.legendValid")}
      </p>
      <p>
        <span className={styles["dashed"]} aria-hidden="true" />
        {t("mapEditor.import.legendInvalid")}
      </p>
    </div>
  );
}

/** Each polygon on the map (color + line pattern by outcome) and the same data as a table. */
export function ImportPreview({ preview }: { preview: QuadrantImport }) {
  const { t } = useTranslation();
  const invalid = preview.features.filter((row) => row.outcome !== "valid").length;
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm text-ink-2" aria-live="polite">
        {t("mapEditor.import.summary", {
          count: preview.features.length,
          invalid,
          file: preview.source_name,
        })}
      </p>
      {invalid > 0 && (
        <InlineNotice tone="critical">
          <p>{t("mapEditor.import.allOrNothing")}</p>
        </InlineNotice>
      )}
      <MapBoundary>
        <Suspense fallback={<p role="status">{t("states.loading.label")}</p>}>
          <ImportPreviewMap features={preview.features} />
        </Suspense>
      </MapBoundary>
      <OutcomeLegend />
      <ImportResultsTable features={preview.features} />
    </div>
  );
}
