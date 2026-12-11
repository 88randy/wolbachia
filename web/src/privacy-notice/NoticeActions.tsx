import { useTranslation } from "react-i18next";
import { useSignOut } from "../session/use-sign-out";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";
import styles from "./notice.module.css";
import type { useNoticeGate } from "./use-notice-gate";

type Gate = ReturnType<typeof useNoticeGate>;

function ConfirmFailure({ isFailed }: { isFailed: boolean }) {
  const { t } = useTranslation();
  return (
    <div role="alert">
      {isFailed && <InlineNotice tone="critical">{t("privacyNotice.gate.failed")}</InlineNotice>}
    </div>
  );
}

/** Confirm, or sign out: the only two ways out. A failed confirmation is announced. */
export function NoticeActions({ gate }: { gate: Gate }) {
  const { t } = useTranslation();
  const { signOut, isBusy } = useSignOut();
  const { data } = gate.notice;
  return (
    <>
      <ConfirmFailure isFailed={gate.confirm.isError} />
      <div className={styles.actions}>
        <Button
          variant="secondary"
          aria-disabled={isBusy || undefined}
          onClick={() => {
            if (!isBusy) void signOut();
          }}
        >
          {t("privacyNotice.gate.signOut")}
        </Button>
        <Button
          loading={gate.confirm.isPending}
          aria-disabled={data === undefined || undefined}
          onClick={() => {
            if (data && !gate.confirm.isPending) gate.confirm.mutate(data);
          }}
        >
          {t("privacyNotice.gate.accept")}
        </Button>
      </div>
    </>
  );
}
