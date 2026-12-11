import { useTranslation } from "react-i18next";
import { EntityName } from "../../lookups/EntityName";
import type { MetricSnapshot } from "./snapshot-query";

/** The zone: the quadrant when there is one, else the center, else the whole organization. */
export function SnapshotArea({ snapshot }: { snapshot: MetricSnapshot }) {
  const { t } = useTranslation();
  if (snapshot.quadrant !== null) return <EntityName kind="quadrant" id={snapshot.quadrant} />;
  if (snapshot.center !== null) return <EntityName kind="center" id={snapshot.center} />;
  return <span>{t("snapshots.area.organization")}</span>;
}
