import { MapPin } from "lucide-react";
import { useState } from "react";
import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { ScanField } from "../../scan/ScanField";
import { scannedCode } from "../../scan/scanned-code";
import { Button } from "../../ui/Button";
import type { ScanFailure } from "./scan-failure";

interface LocationScanProps {
  /** The location already scanned, or undefined while the screen waits for it. */
  location: string | undefined;
  error?: ScanFailure | undefined;
  inputRef: Ref<HTMLInputElement>;
  onScan: (code: string) => void;
  onChange: () => void;
}

function CurrentLocation({ code, onChange }: { code: string; onChange: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-tint p-3">
      <MapPin aria-hidden="true" className="size-5 flex-none text-action" />
      <p className="m-0 min-w-0 flex-1 font-mono text-base font-semibold text-ink">
        {t("stockScan.location.current", { code })}
      </p>
      <Button variant="secondary" size="sm" onClick={onChange}>
        {t("stockScan.location.change")}
      </Button>
    </div>
  );
}

/** Step one of put-away and count: scan (or type) the location, then it stays on screen. */
export function LocationScan({ location, error, inputRef, onScan, onChange }: LocationScanProps) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  if (location !== undefined) return <CurrentLocation code={location} onChange={onChange} />;
  return (
    <div className="max-w-lg">
      <ScanField
        id="stock-scan-location"
        inputRef={inputRef}
        label={t("stockScan.location.label")}
        hint={t("stockScan.location.hint")}
        error={error ? t(error.key) : undefined}
        value={text}
        onChange={setText}
        onScan={(code) => {
          setText("");
          const wanted = scannedCode(code);
          if (wanted !== "") onScan(wanted);
        }}
      />
    </div>
  );
}
