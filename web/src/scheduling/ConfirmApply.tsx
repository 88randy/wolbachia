import * as Primitive from "@radix-ui/react-dialog";
import type { RefObject } from "react";
import { ConfirmDialogContent } from "../ui/ConfirmDialogContent";
import { OVERLAY_CLASS } from "../ui/overlay-classes";

interface ConfirmApplyProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  consequence: string;
  actionLabel: string;
  onConfirm: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
}

/** A confirmation that a wizard opens from its own Next button, and that names the consequence. */
export function ConfirmApply(props: ConfirmApplyProps) {
  const { open, onOpenChange, returnFocus, onConfirm, ...text } = props;
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className={OVERLAY_CLASS} />
        <ConfirmDialogContent
          {...text}
          onCloseAutoFocus={(event) => {
            if (!returnFocus?.current?.isConnected) return;
            event.preventDefault();
            returnFocus.current.focus();
          }}
          onConfirm={() => {
            onOpenChange(false);
            onConfirm();
          }}
        />
      </Primitive.Portal>
    </Primitive.Root>
  );
}
