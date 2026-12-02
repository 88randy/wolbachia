import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { asPolygon } from "./permit-geometry";
import type { PermitStatus } from "./permit-status";
import { PermitZoneInvalid } from "./PermitZoneInvalid";
import { PermitZoneMapView } from "./PermitZoneMapView";
import { PermitZoneTable } from "./PermitZoneTable";

/** The official zone: a map at a glance, and always the vertex table as the readable equivalent. */
export function PermitZone({ geometry, status }: { geometry: unknown; status: PermitStatus }) {
  const { t } = useTranslation();
  const polygon = asPolygon(geometry);
  const isMalformed = polygon === null && geometry !== null && geometry !== undefined;
  return (
    <Section title={t("permits.zone.title")} description={t("permits.zone.hint")} inset="flush">
      {polygon && (
        <div className="px-5 py-4">
          <PermitZoneMapView polygon={polygon} status={status} />
        </div>
      )}
      {isMalformed ? (
        <div className="px-5 py-4">
          <PermitZoneInvalid />
        </div>
      ) : (
        <PermitZoneTable geometry={geometry} />
      )}
    </Section>
  );
}
