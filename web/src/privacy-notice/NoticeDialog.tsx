import { useId } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { useModalDialog } from "../session/use-modal-dialog";
import voidStyles from "../void/void-dialog.module.css";
import { NoticeActions } from "./NoticeActions";
import { NoticeBody } from "./NoticeBody";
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
  return (
    <dialog
      ref={ref}
      className={cn(voidStyles.dialog, voidStyles.dialogWide)}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
      }}
    >
      <h2
        id={titleId}
        data-notice-title
        tabIndex={-1}
        className={cn(voidStyles.title, styles.title)}
      >
        {t("privacyNotice.gate.title")}
      </h2>
      <div aria-live="polite">
        <NoticeBody gate={gate} />
      </div>
      <NoticeActions gate={gate} />
    </dialog>
  );
}
