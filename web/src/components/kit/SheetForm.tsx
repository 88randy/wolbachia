import { useState } from "react";
import type { ReactNode, SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { FormFooter } from "./FormFooter";
import { FormLayout } from "./FormLayout";
import { FormSheet, useFormSheetClose } from "./FormSheet";

export interface SheetFormProps {
  /** The list's "Nuevo …" button. */
  trigger: ReactNode;
  title: string;
  description?: string;
  submitLabel: string;
  /** Called with `close`; the caller closes the panel when the server accepted. */
  onSubmit: (close: () => void) => void;
  canSubmit: boolean;
  /** Why the submit is blocked, said in the footer status line while it is. */
  blockedReason?: string;
  isBusy: boolean;
  /** The failure, with its next step, above the sections. */
  failure?: string;
  destructive?: boolean;
  onReset?: () => void;
  /** Unsaved input: closing the panel asks before it is lost (see `FormSheet`). */
  isDirty?: boolean;
  /** `FormSection`s. */
  children: ReactNode;
}

function SheetFooter(props: SheetFormProps & { close: () => void }) {
  const { t } = useTranslation();
  const cancel = useFormSheetClose(props.close);
  return (
    <FormFooter status={props.canSubmit ? undefined : props.blockedReason}>
      <Button variant="secondary" onClick={cancel}>
        {t("common.actions.cancel")}
      </Button>
      <Button
        type="submit"
        variant={props.destructive ? "destructive" : "primary"}
        loading={props.isBusy}
        aria-disabled={!props.canSubmit || undefined}
      >
        {props.submitLabel}
      </Button>
    </FormFooter>
  );
}

function submitter(props: SheetFormProps, close: () => void) {
  return (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Portalled pickers inside the panel bubble their own submits here: ignore them.
    if (event.target !== event.currentTarget) return;
    if (props.canSubmit && !props.isBusy) props.onSubmit(close);
  };
}

/**
 * An in-panel create/edit form of a list (#452): `FormSheet` + `FormLayout` with a sticky footer
 * (Cancel, then the one action). The list keeps its filters and scroll behind the panel.
 */
export function SheetForm(props: SheetFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => {
    setIsOpen(false);
    props.onReset?.();
  };
  return (
    <FormSheet
      trigger={props.trigger}
      title={props.title}
      description={props.description}
      open={isOpen}
      isDirty={props.isDirty}
      onOpenChange={(next) => {
        setIsOpen(next);
        if (!next) props.onReset?.();
      }}
    >
      <FormLayout
        label={props.title}
        surface="plain"
        notices={props.failure && <InlineNotice tone="critical">{props.failure}</InlineNotice>}
        footer={<SheetFooter {...props} close={close} />}
        onSubmit={submitter(props, close)}
      >
        {props.children}
      </FormLayout>
    </FormSheet>
  );
}
