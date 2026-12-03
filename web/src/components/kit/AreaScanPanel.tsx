import { useTranslation } from "react-i18next";
import { ScanField } from "../../scan/ScanField";
import { useRecordScan } from "../../scan/use-record-scan";
import { AreaScanResults } from "./AreaScanResults";

const PROBLEM_KEY = {
  notFound: "kit.area.scanNotFound",
  failed: "kit.area.scanFailed",
} as const;

/**
 * Scan mode of an area home: one focused code field with its camera button, up to five matching
 * records under it, and a plain message (the text stays) when the code is not found.
 */
export function AreaScanPanel({ onOpened }: { onOpened: () => void }) {
  const { t } = useTranslation();
  const scan = useRecordScan(onOpened);
  return (
    <div className="flex flex-col gap-2">
      <ScanField
        id="area-scan-code"
        label={t("kit.area.scan")}
        hint={t("kit.area.scanHint")}
        value={scan.text}
        onChange={scan.change}
        onScan={(code) => void scan.submit(code)}
        error={scan.problem === null ? undefined : t(PROBLEM_KEY[scan.problem])}
      />
      <AreaScanResults
        hits={scan.hits}
        notFoundQuery={scan.problem === "notFound" ? scan.text.trim() : null}
        onOpened={onOpened}
      />
    </div>
  );
}
