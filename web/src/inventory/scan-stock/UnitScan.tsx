import { useState } from "react";
import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { ScanField } from "../../scan/ScanField";

interface UnitScanProps {
  /** Disabled until the location is known. */
  isLocked: boolean;
  inputRef: Ref<HTMLInputElement>;
  onScan: (code: string) => void;
}

/**
 * Step two: each lot or piece, one after another. The text goes as read (a lot label is
 * `wbf:1:lot:<id>` and the server resolves it); the field empties and keeps focus for the next.
 */
export function UnitScan({ isLocked, inputRef, onScan }: UnitScanProps) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  return (
    <div className="max-w-lg">
      <ScanField
        id="stock-scan-unit"
        isRaw
        inputRef={inputRef}
        label={t("stockScan.unit.label")}
        hint={t(isLocked ? "stockScan.unit.needLocation" : "stockScan.unit.hint")}
        disabled={isLocked}
        value={text}
        onChange={setText}
        onScan={(code) => {
          setText("");
          if (code !== "") onScan(code);
        }}
      />
    </div>
  );
}
