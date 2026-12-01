import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useModalDialog } from "../session/use-modal-dialog";
import styles from "./void-dialog.module.css";
import { VoidDialogForm } from "./VoidDialogForm";
import { useVoidForm } from "./use-void-form";
import type { VoidChoice } from "./use-void-form";
import type { VoidResult } from "./submit-void";
import type { VoidLimits } from "./void-limits";

export interface VoidDialogProps {
  reasonPolicy?: "catalog" | "required-note";
  /** Domain-specific effect of this correction, shown before the required reason. */
  consequence?: string;
  /** Code or name of the record, shown in the title ("Void OV-010"). */
  record: string;
  /** From `useVoidLimits()` (the server's values in `GET /me/`). */
  limits: VoidLimits;
  /** Sends the void with the selected code and normalized Other text: `submitVoid(() => client.POST(...))`. */
  submit: (choice: VoidChoice) => Promise<VoidResult>;
  /** The server voided the record: close the dialog and refresh what shows it. */
  onVoided: () => void;
  /** The user gave up (Cancel or Escape). Not called while a request is in flight. */
  onCancel: () => void;
}

const REASON_FIELD = "select";

/**
 * A browser can close a modal `<dialog>` by itself (a second Escape, the close-watcher rule) even
 * when `cancel` was prevented. While a request is in flight it is opened again and focus goes
 * back to the reason; otherwise the user gave up. A dialog that React already removed (it is not
 * connected) or that is open is left alone.
 */
function keepOpenWhileBusy(dialog: HTMLDialogElement, isBusy: boolean, onCancel: () => void) {
  if (!dialog.isConnected || dialog.open) return;
  if (isBusy) {
    dialog.showModal();
    dialog.querySelector<HTMLElement>(REASON_FIELD)?.focus();
  } else {
    onCancel();
  }
}

/**
 * The shared "Void with reason" modal (#32). Mount it to open it, unmount it to close it. It is a
 * native modal `<dialog>`: the page behind is inert, Tab stays inside, and focus returns to the
 * button that opened it. It starts on Cancel; Escape and Cancel give up, unless a
 * request is in flight. Nothing here deletes anything: the server stores who, when and why.
 */
export function VoidDialog(props: VoidDialogProps) {
  const { record, limits, submit, onVoided, onCancel, reasonPolicy } = props;
  const { t } = useTranslation();
  const titleId = useId();
  const dialogRef = useModalDialog("[data-void-cancel]");
  const form = useVoidForm({ limits, submit, onVoided, reasonPolicy });
  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!form.isBusy) onCancel();
      }}
      onClose={(event) => {
        keepOpenWhileBusy(event.currentTarget, form.isBusy, onCancel);
      }}
    >
      <h2 id={titleId} className={styles.title}>
        {t("voiding.dialog.title", { record })}
      </h2>
      <p className={styles.hint}>{t("voiding.dialog.hint")}</p>
      {props.consequence && <p className={styles.hint}>{props.consequence}</p>}
      <VoidDialogForm form={form} alertId={`${titleId}-failure`} onCancel={onCancel} />
    </dialog>
  );
}
