import type { Schemas } from "@wolbachia/api-client";
import { Map as MapIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LazyGeographyMap } from "../../quadrants/geography/LazyGeographyMap";
import type { MapCourier } from "../../quadrants/geography/map-types";
import { Section } from "../../components/kit/Section";
import { CourierDot } from "../../quadrants/geography/CourierDot";
import { EmptyState } from "../../ui/EmptyState";
import { InlineNotice } from "../../ui/InlineNotice";
import type { LngLat } from "../track/track-model";

interface Props {
  quadrants: readonly Schemas["Quadrant"][];
  couriers: readonly MapCourier[];
  track: readonly LngLat[][];
  staleAfterMinutes: number;
  /** Error keys of the position and track reads, already filtered by permission. */
  errors: readonly ("live.position.error" | "live.track.error")[];
}

function MapErrors({ errors }: Pick<Props, "errors">) {
  const { t } = useTranslation();
  return errors.map((key) => (
    <div key={key} className="px-5 pt-3">
      <InlineNotice tone="warning">{t(key)}</InlineNotice>
    </div>
  ));
}

/** W28 map: work areas, couriers' last positions and the focused courier's track. */
export function LiveMapCard({ quadrants, couriers, track, errors, staleAfterMinutes }: Props) {
  const { t } = useTranslation();
  const hasContent = quadrants.length > 0 || couriers.length > 0 || track.length > 0;
  return (
    <Section
      title={
        <span className="inline-flex items-center gap-2">
          <MapIcon aria-hidden="true" className="size-4" />
          {t("live.mapTitle")}
        </span>
      }
      inset="flush"
    >
      <div className="flex flex-col">
        <MapErrors errors={errors} />
        {hasContent ? (
          <LazyGeographyMap quadrants={quadrants} couriers={couriers} track={track} />
        ) : (
          <div className="p-5">
            <EmptyState kind="noData" message={t("live.noMap")} />
          </div>
        )}
        {couriers.length > 0 && <PositionLegend minutes={staleAfterMinutes} />}
      </div>
    </Section>
  );
}

function PositionLegend({ minutes }: { minutes: number }) {
  const { t } = useTranslation();
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1 border-t border-line px-5 py-3 text-label text-ink-2">
      <li className="flex items-center gap-2">
        <span aria-hidden="true">
          <CourierDot label="" isStale={false} />
        </span>
        {t("live.legend.recent", { minutes })}
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true">
          <CourierDot label="" isStale />
        </span>
        {t("live.legend.stale", { minutes })}
      </li>
    </ul>
  );
}
