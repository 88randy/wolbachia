import { StatusBadge } from "@/components/kit/StatusBadge";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useCan } from "../../../session/use-can";
import { permissionLabel } from "../permission-labels";
import { ROW_KEYS } from "./centers-api";
import type { ReadinessRow } from "./centers-api";

function RowStatus({ row }: { row: ReadinessRow }) {
  const state = !row.is_blocking ? "info" : row.count === 0 ? "ready" : "pending";
  return <StatusBadge domain="centerCloseCheck" state={state} />;
}

function WhoCan({ permission }: { permission: string }) {
  const { t, i18n } = useTranslation();
  const label = permissionLabel(permission, t, (key) => i18n.exists(key));
  return (
    <p className="m-0 text-label text-ink-2">
      {t("centersAdmin.close.whoCan", { permission: label })}
    </p>
  );
}

/** One checklist row: status, a plain one-line explanation, its count and ONE action. */
export function CloseRow({ row, children }: { row: ReadinessRow; children: ReactNode }) {
  const { t } = useTranslation();
  const can = useCan();
  const keys = ROW_KEYS[row.key];
  const isDone = row.is_blocking && row.count === 0;
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <RowStatus row={row} />
        <h3 className="m-0 text-label font-semibold">{t(keys.title)}</h3>
        {row.count > 0 && (
          <span className="text-label text-ink-2 tabular-nums">
            {t("centersAdmin.close.count", { count: row.count })}
          </span>
        )}
      </div>
      <p className="m-0 text-label text-ink-2">{t(keys.help)}</p>
      {!isDone &&
        row.count > 0 &&
        (can(row.permission) ? children : <WhoCan permission={row.permission} />)}
    </li>
  );
}
