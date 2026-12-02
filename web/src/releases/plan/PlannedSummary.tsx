import { useTranslation } from "react-i18next";
import styles from "../permits/permits.module.css";
import type { CourierOption, ReleasePoint } from "./plan-query";
import type { PlannedRelease } from "./use-plan-release";

interface Props {
  planned: PlannedRelease;
  points: ReleasePoint[];
  couriers: CourierOption[];
}

/** The task the server created, in a live region so the result is announced. */
export function PlannedSummary({ planned, points, couriers }: Props) {
  const { t } = useTranslation();
  const point = points.find((row) => row.id === planned.release_point_id);
  const courier = couriers.find((row) => row.id === planned.courier_id);
  return (
    <div role="status" className={styles.form}>
      <p className={styles.note}>{t("releases.plan.done")}</p>
      <dl>
        <div className={styles.fact}>
          <dt>{t("releases.plan.point")}</dt>
          <dd>{point?.code ?? planned.release_point_id}</dd>
        </div>
        <div className={styles.fact}>
          <dt>{t("releases.plan.courier")}</dt>
          <dd>{courier?.display_name ?? planned.courier_id}</dd>
        </div>
        <div className={styles.fact}>
          <dt>{t("releases.plan.date")}</dt>
          <dd>{planned.due_date}</dd>
        </div>
      </dl>
    </div>
  );
}
