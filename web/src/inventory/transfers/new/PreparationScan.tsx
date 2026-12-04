import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ScanField } from "../../../scan/ScanField";
import type { NewTransfer } from "./use-new-transfer";
import { useTransferScan } from "./use-transfer-scan";
import { PreparationPicker } from "./PreparationPicker";
import { PreparationScanNotice } from "./PreparationScanNotice";
import { PreparationScanChoices } from "./PreparationScanChoices";

/**
 * Scan-first bar of W12 (design: "Escanea piezas o lotes", "Elegir de la lista"): a scanner,
 * the keyboard or the camera adds lot and piece lines; the list picker is the fallback.
 * Keyed by route in the parent, so a route change starts a clean queue.
 */
export function PreparationScan({ form }: { form: NewTransfer }) {
  const { t } = useTranslation();
  const scan = useTransferScan(form);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
  }, []);
  const isLocked = form.isBusy || form.isFrozen;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3 rounded-xl border border-action/40 bg-tint p-4">
        <div className="min-w-[min(100%,16rem)] flex-1">
          <ScanField
            id="transfer-scan-code"
            label={t("transfers.new.scanLabel")}
            hint={t("transfers.new.scanHint")}
            value={scan.text}
            onChange={scan.setText}
            onScan={scan.scan}
            inputRef={input}
            readOnly={isLocked}
          />
        </div>
        <PreparationPicker form={form} onPick={scan.pick} />
      </div>
      <PreparationScanNotice notice={scan.notice} waiting={scan.waiting} />
      <PreparationScanChoices scan={scan} />
    </div>
  );
}
