import { ScanLine } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useOpenSearchPalette } from "../../shell/command-context";
import { Tooltip } from "../../ui/Tooltip";

/**
 * The scan control of an area home: one icon button in the title row that opens the global
 * palette ready for a code. A scanner types the printed label there and the palette reads it, so
 * there is no second search field on the page.
 */
export function AreaScan() {
  const { t } = useTranslation();
  const openSearch = useOpenSearchPalette();
  const label = t("kit.area.scan");
  return (
    <Tooltip content={label}>
      <button
        type="button"
        aria-label={label}
        onClick={() => {
          openSearch("");
        }}
        className="inline-flex size-10 items-center justify-center rounded-lg border border-line bg-surface text-ink-2 shadow-xs hover:text-ink"
      >
        <ScanLine aria-hidden="true" className="size-4" />
      </button>
    </Tooltip>
  );
}
