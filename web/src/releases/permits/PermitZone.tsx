import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../ui/InlineNotice";
import { asPolygon } from "./permit-geometry";
import type { PermitStatus } from "./permit-status";
import { PermitZoneMapView } from "./PermitZoneMapView";
import { PermitZoneTable } from "./PermitZoneTable";
import styles from "./permits.module.css";

/** The official zone: a map at a glance, and always the vertex table as the readable equivalent. */
export function PermitZone({ geometry, status }: { geometry: unknown; status: PermitStatus }) {
  const { t } = useTranslation();
  const polygon = asPolygon(geometry);
  const isMalformed = polygon === null && geometry !== null && geometry !== undefined;
  return (
    <section aria-labelledby="permit-zone" className={styles.panel}>
      <h2 id="permit-zone" className={styles.panelTitle}>
        {t("permits.zone.title")}
      </h2>
      <p className={styles.muted}>{t("permits.zone.hint")}</p>
      {polygon && <PermitZoneMapView polygon={polygon} status={status} />}
      {isMalformed && <InlineNotice tone="warning">{t("permits.zone.invalid")}</InlineNotice>}
      <PermitZoneTable geometry={geometry} />
    </section>
  );
}
