import { isUuid } from "../lookups/entity-sources";
import { EntityName } from "../lookups/EntityName";
import { Ban } from "lucide-react";
import { useTranslation } from "react-i18next";
import styles from "./data-table.module.css";
import type { VoidInfo } from "./table-types";

/**
 * Badge, reason and author of a voided record, written out under the row's first cell. The
 * design shows them on hover or focus; they are always visible here because content that only
 * appears on hover is out of reach for keyboard and touch users (WCAG 1.4.13).
 */
export function VoidedDetail({ info }: { info: VoidInfo }) {
  const { t } = useTranslation();
  return (
    <div className={styles.voidDetail}>
      <span className={styles.badge}>
        <Ban className={styles.badgeIcon} aria-hidden="true" />
        {t("status.label.voided")}
      </span>
      <span className={styles.voidReason}>
        <span>{t("table.voided.reason", { reason: info.reason })}</span>
        {info.note !== undefined && <span>{info.note}</span>}
      </span>
      {isUuid(info.author) ? (
        <span>
          {t("table.voided.author", { author: "" })}
          <EntityName kind="user" id={info.author} />
        </span>
      ) : (
        <span>{t("table.voided.author", { author: info.author })}</span>
      )}
      {info.when !== undefined && <span>{t("table.voided.when", { when: info.when })}</span>}
    </div>
  );
}
