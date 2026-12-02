import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useFormatNumber } from "../format/use-formatters";
import styles from "./shifts.module.css";

/** The courier answers under one observation: the note and how much evidence came with it. */
export function ShiftReplies({
  replies,
}: {
  replies: readonly Schemas["ShiftObservationReply"][];
}) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const number = useFormatNumber();
  if (replies.length === 0) return null;
  return (
    <section aria-label={t("shift.reply.title")}>
      <strong>{t("shift.reply.title")}</strong>
      <ul className={styles.timeline}>
        {replies.map((reply) => (
          <li key={reply.id}>
            <time dateTime={reply.server_received_at}>
              {t("shift.reply.received")}: {format(reply.server_received_at)}
            </time>
            <p className={styles.reason}>{reply.note}</p>
            {reply.evidence_ids.length > 0 && (
              <p>
                {t("shift.reply.evidence")}: {number(reply.evidence_ids.length)}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
