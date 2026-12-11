import { useTranslation } from "react-i18next";
import { ScrollRegion } from "../ui/ScrollRegion";
import { InlineNotice } from "../ui/InlineNotice";
import { Button } from "../ui/Button";
import voidStyles from "../void/void-dialog.module.css";
import { NoticePurposes } from "./NoticePurposes";
import styles from "./notice.module.css";
import type { useNoticeGate } from "./use-notice-gate";

type Gate = ReturnType<typeof useNoticeGate>;

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <InlineNotice tone="critical">
      {t("privacyNotice.gate.loadFailed")}{" "}
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {t("privacyNotice.gate.retry")}
      </Button>
    </InlineNotice>
  );
}

/** The text to read (or why it is not there yet) and the optional uses under it. */
export function NoticeBody({ gate }: { gate: Gate }) {
  const { t } = useTranslation();
  const { data, isPending, refetch } = gate.notice;
  if (isPending) return <p className="m-0">{t("privacyNotice.gate.loading")}</p>;
  if (data === undefined)
    return (
      <LoadFailed
        onRetry={() => {
          void refetch();
        }}
      />
    );
  return (
    <>
      <p className={voidStyles.hint}>{t("privacyNotice.gate.intro", { version: data.version })}</p>
      <ScrollRegion label={t("privacyNotice.gate.bodyLabel")} className={styles.body}>
        <div lang={data.locale}>{data.body}</div>
      </ScrollRegion>
      <NoticePurposes
        purposes={data.purposes}
        consents={gate.consents}
        onChange={gate.setConsent}
      />
    </>
  );
}
