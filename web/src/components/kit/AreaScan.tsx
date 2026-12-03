import { ScanLine } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip } from "../../ui/Tooltip";
import { AreaScanPanel } from "./AreaScanPanel";
import { useAreaScanOpen } from "./use-area-scan-open";

/**
 * The scan control of an area home: one icon button in the title row that opens scan mode, a
 * small popover anchored to it with one code field (scanner, keyboard or camera). A code opens
 * its record; there is no second search field on the page and no navigation list.
 */
export function AreaScan() {
  const { t } = useTranslation();
  const { isOpen, setOpen, onOpened, onCloseAutoFocus } = useAreaScanOpen();
  const label = t("kit.area.scan");
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <Tooltip content={label}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className="inline-flex size-10 items-center justify-center rounded-lg border border-line bg-surface text-ink-2 shadow-xs hover:text-ink"
          >
            <ScanLine aria-hidden="true" className="size-4" />
          </button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent
        align="end"
        className="w-96 max-w-[calc(100vw-2rem)]"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <AreaScanPanel onOpened={onOpened} />
      </PopoverContent>
    </Popover>
  );
}
