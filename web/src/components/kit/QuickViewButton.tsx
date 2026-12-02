import { Link } from "@tanstack/react-router";
import { PanelRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Tooltip } from "../../ui/Tooltip";
import { usePeek } from "./use-peek";

/** Row action that opens the list's quick view: an icon link with its name in a tooltip. */
export function QuickViewButton({ code }: { code: string }) {
  const { t } = useTranslation();
  const peek = usePeek();
  const label = t("kit.quickView.open");
  return (
    <Tooltip content={label}>
      <Link
        {...peek.linkFor(code)}
        aria-label={`${label} ${code}`}
        className="inline-flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-surface-muted hover:text-ink"
      >
        <PanelRight aria-hidden="true" className="size-4" />
      </Link>
    </Tooltip>
  );
}
