import { StatusBadge } from "@/components/kit/StatusBadge";
import { useTranslation } from "react-i18next";
import type { Motorcycle } from "./fleet-query";
import { blockedReasonKey, motorcycleStatus } from "./motorcycle-status";
import styles from "./fleet.module.css";
export function MotorcycleStatusBadge({
  motorcycle,
  compact = false,
}: {
  motorcycle: Motorcycle;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const status = motorcycleStatus(motorcycle);
  return (
    <div className={styles.content}>
      <StatusBadge domain="motorcycle" state={status} />
      {!compact && motorcycle.is_blocked && <span>{t(blockedReasonKey(motorcycle))}</span>}
    </div>
  );
}
