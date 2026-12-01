import { useTranslation } from "react-i18next";
import { web } from "@wolbachia/tokens";
import { useMapTheme } from "../../quadrants/geography/use-map-theme";
import { isBlocked, STATUS_TONE } from "./permit-status";
import type { PermitStatus } from "./permit-status";

const { strokeWidth, dash, sampleLength } = web.mapZone;

/**
 * Legend over the map, bottom-left (above the attribution so they never overlap on a phone): a
 * sample of the outline (color + solid or dashed) and what it means in words. Render it as a child
 * of `<Map>`.
 */
export function PermitZoneLegend({ status }: { status: PermitStatus }) {
  const { t } = useTranslation();
  const color = useMapTheme().status[STATUS_TONE[status]].fg;
  const blocked = isBlocked(status);
  return (
    <div className="absolute bottom-7 left-1 right-1 z-[2] w-fit rounded-lg bg-surface/90 px-2 py-1 text-xs leading-4 text-ink">
      <p className="m-0 flex items-center gap-2 font-semibold">
        <svg aria-hidden="true" width={sampleLength} height={strokeWidth} className="flex-none">
          <line
            x1="0"
            x2={sampleLength}
            y1={strokeWidth / 2}
            y2={strokeWidth / 2}
            stroke={color}
            strokeWidth={strokeWidth}
            {...(blocked
              ? { strokeDasharray: dash.map((part) => part * strokeWidth).join(" ") }
              : {})}
          />
        </svg>
        {t("permits.zone.legendLabel")}
      </p>
      <p className="m-0 text-ink-2">
        {t(blocked ? "permits.zone.legendDashed" : "permits.zone.legendSolid")}
      </p>
    </div>
  );
}
