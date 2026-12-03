import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { HistoryEntry } from "./discovery-query";
import { historyScreen } from "./record-links";

/** Who did it and why, then the records it relates to (each opens its own history). */
export function HistoryEntryDetail({ entry }: { entry: HistoryEntry }) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-col gap-0.5">
      {entry.author && <span>{t("discovery.history.by", { name: entry.author.username })}</span>}
      {entry.reason && <span>{t("discovery.history.reason", { reason: entry.reason })}</span>}
      {entry.refs.map((ref) => (
        <Link
          key={`${ref.type}-${ref.code}`}
          {...historyScreen(ref.type, ref.code)}
          className="w-fit font-semibold text-action hover:underline"
        >
          {t("discovery.history.related", {
            type: t(`discovery.typeOne.${ref.type}`),
            code: ref.code,
          })}
        </Link>
      ))}
    </span>
  );
}
