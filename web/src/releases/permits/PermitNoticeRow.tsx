import { StatusBadge } from "@/components/kit/StatusBadge";
import { useTranslation } from "react-i18next";
import { useFormatNumber } from "../../format/use-formatters";
import type { Permit } from "./permits-query";
import styles from "./permits.module.css";

type Notice = NonNullable<Permit["suspension"]>["notices"][number];

/** One recipient kind and its outcome: text plus icon through the pill, never only a color. */
export function PermitNoticeRow({ notice }: { notice: Notice }) {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  const kind = notice.kind === "courier" ? "Courier" : "Coordinator";
  return (
    <tr>
      <td>{t(`permits.notice.kind${kind}`)}</td>
      <td>
        <StatusBadge
          domain="permitNotice"
          state={notice.status === "recorded" ? "recorded" : "delivery_unavailable"}
        />
      </td>
      <td className={styles.number}>{formatNumber(notice.count)}</td>
    </tr>
  );
}
