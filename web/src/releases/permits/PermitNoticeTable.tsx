import { StatusBadge } from "@/components/kit/StatusBadge";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { useFormatNumber } from "../../format/use-formatters";
import type { Permit } from "./permits-query";

type Notice = NonNullable<Permit["suspension"]>["notices"][number];

/** Notice outcome by kind of recipient (courier, coordinator): text plus icon, never only color. */
function useNoticeColumns(): CardTableColumn<Notice>[] {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  return [
    {
      id: "kind",
      header: t("permits.notice.kind"),
      cell: (row) =>
        t(row.kind === "courier" ? "permits.notice.kindCourier" : "permits.notice.kindCoordinator"),
    },
    {
      id: "status",
      header: t("permits.notice.status"),
      cell: (row) => (
        <StatusBadge
          domain="permitNotice"
          state={row.status === "recorded" ? "recorded" : "delivery_unavailable"}
        />
      ),
    },
    {
      id: "count",
      header: t("permits.notice.count"),
      align: "end",
      cell: (row) => formatNumber(row.count),
    },
  ];
}

export function PermitNoticeTable({ notices }: { notices: readonly Notice[] }) {
  const { t } = useTranslation();
  const columns = useNoticeColumns();
  return (
    <CardTable
      label={t("permits.notice.caption")}
      columns={columns}
      rows={notices}
      rowKey={(row) => `${row.kind}:${row.status}`}
    />
  );
}
