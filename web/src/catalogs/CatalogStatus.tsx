import { StatusBadge } from "@/components/kit/StatusBadge";
import { useTranslation } from "react-i18next";
import { useFormatDate } from "../format/use-formatters";
import type { CatalogItem } from "./catalogs-query";
import styles from "./catalogs.module.css";
/** Shared icon/text pills preserve fixed, active and deactivated meanings. */
export function CatalogStatus({ item }: { item: CatalogItem }) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const state = item.is_other ? "fixed" : item.is_active ? "active" : "inactive";
  return (
    <div className={styles.actions}>
      <StatusBadge domain="catalogItem" state={state} />
      {!item.is_active && item.deactivated_at && (
        <span className={styles.timestamp}>
          {formatDate(item.deactivated_at)} ·{" "}
          {item.deactivated_by_username ?? t("catalogs.table.unknownAuthor")}
        </span>
      )}
    </div>
  );
}
