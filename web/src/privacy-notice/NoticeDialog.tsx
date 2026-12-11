import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useModalDialog } from "../session/use-modal-dialog";
import { useSignOut } from "../session/use-sign-out";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";
import voidStyles from "../void/void-dialog.module.css";
import { NoticePurposes } from "./NoticePurposes";
import styles from "./notice.module.css";
import { useNoticeGate } from "./use-notice-gate";

const TITLE_FOCUS = "[data-notice-title]";

/**
 * The privacy notice as a modal nobody can dismiss: Escape does nothing, the page behind is inert,
 * and the only ways out are confirming or signing out. Focus starts on the title and returns to
 * where it was once the notice is confirmed.
 */
export function NoticeDialog() {
  const { t } = useTranslation();
  const titleId = useId();
  const ref = useModalDialog(TITLE_FOCUS);
  const gate = useNoticeGate();
  const { signOut, isBusy: isSigningOut } = useSignOut();
  const { data, isError, isPending } = gate.notice;
  return (
    <dialog
      ref={ref}
      className={`${voidStyles.dialog} ${voidStyles.dialogWide}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
      }}
    >
      <h2
        id={titleId}
        data-notice-title
        tabIndex={-1}
        className={`${voidStyles.title} ${styles.title}`}
      >
        {t("privacyNotice.gate.title")}
      </h2>
      <div aria-live="polite">
        {isPending && <p className="m-0">{t("privacyNotice.gate.loading")}</p>}
      </div>
      {isError && (
        <InlineNotice tone="critical">
          {t("privacyNotice.gate.loadFailed")}{" "}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void gate.notice.refetch();
            }}
          >
            {t("privacyNotice.gate.retry")}
          </Button>
        </InlineNotice>
      )}
      {data && (
        <>
          <p className={voidStyles.hint}>
            {t("privacyNotice.gate.intro", { version: data.version })}
          </p>
          <div
            role="region"
            tabIndex={0}
            aria-label={t("privacyNotice.gate.bodyLabel")}
            lang={data.locale}
            className={styles.body}
          >
            {data.body}
          </div>
          <NoticePurposes
            purposes={data.purposes}
            consents={gate.consents}
            onChange={gate.setConsent}
          />
        </>
      )}
      <div role="alert">
        {gate.confirm.isError && (
          <InlineNotice tone="critical">{t("privacyNotice.gate.failed")}</InlineNotice>
        )}
      </div>
      <div className={styles.actions}>
        <Button
          variant="secondary"
          aria-disabled={isSigningOut || undefined}
          onClick={() => {
            if (!isSigningOut) void signOut();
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
    </dialog>
  );
}
