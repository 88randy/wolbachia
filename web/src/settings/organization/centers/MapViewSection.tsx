import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FactList } from "../../../components/kit/FactList";
import { FormSheet } from "../../../components/kit/FormSheet";
import { Section } from "../../../components/kit/Section";
import { useCan } from "../../../session/use-can";
import { Button } from "../../../ui/Button";
import { MapViewForm } from "./MapViewForm";
import type { MapViewDraft } from "./MapViewForm";
import { mapViewsOptions, uncoveredOptions } from "./map-views-api";
import type { MapViewRow } from "./map-views-api";
import { useCentersScope } from "./use-centers-scope";

const ORGANIZATION_UPDATE = "organization.update";
const MAP_EXTRACT_MANAGE = "map_extract.manage";

function UncoveredQuadrants({ center }: { center: string }) {
  const { t } = useTranslation();
  const query = useQuery(uncoveredOptions(useCentersScope(), center));
  if (!query.data) return null;
  const { count, results } = query.data;
  const value =
    count === 0
      ? t("centersAdmin.mapView.allCovered")
      : t("centersAdmin.mapView.uncoveredList", {
          count,
          codes: results.map((row) => row.code).join(", "),
        });
  return (
    <FactList facts={[{ id: "uncovered", label: t("centersAdmin.mapView.uncovered"), value }]} />
  );
}

function MapViewSheet({ center, initial }: { center: string | null; initial: MapViewDraft }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const trigger = (
    <Button size="sm" variant="secondary">
      {t("centersAdmin.mapView.edit")}
    </Button>
  );
  return (
    <FormSheet
      trigger={trigger}
      title={t("centersAdmin.mapView.formTitle")}
      description={t("centersAdmin.mapView.description")}
      open={open}
      onOpenChange={setOpen}
    >
      {open && (
        <MapViewForm
          center={center}
          initial={initial}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </FormSheet>
  );
}

function useViewText(row: MapViewRow | undefined, center: string | null): string {
  const { t } = useTranslation();
  if (!row) return t(center ? "centersAdmin.mapView.inherits" : "centersAdmin.mapView.automatic");
  return t("centersAdmin.mapView.value", {
    longitude: row.longitude.toFixed(4),
    latitude: row.latitude.toFixed(4),
    zoom: row.zoom,
  });
}

/**
 * Where the web and phone maps open (#462): the view of `center`, or of the organization when
 * `center` is null. Unset views inherit (organization view, then quadrant or extract bounds).
 */
export function MapViewSection({ center }: { center: string | null }) {
  const { t } = useTranslation();
  const can = useCan();
  const isAllowed = can(ORGANIZATION_UPDATE);
  const query = useQuery({ ...mapViewsOptions(useCentersScope()), enabled: isAllowed });
  const row = query.data?.find((view) => view.center === center);
  const value = useViewText(row, center);
  if (!isAllowed) return null;
  const initial: MapViewDraft = row
    ? { location: [row.longitude, row.latitude], zoom: String(row.zoom) }
    : { location: null, zoom: "12" };
  return (
    <Section
      title={t("centersAdmin.mapView.title")}
      actions={<MapViewSheet center={center} initial={initial} />}
    >
      <FactList facts={[{ id: "view", label: t("centersAdmin.mapView.current"), value }]} />
      {center && can(MAP_EXTRACT_MANAGE) && <UncoveredQuadrants center={center} />}
    </Section>
  );
}
