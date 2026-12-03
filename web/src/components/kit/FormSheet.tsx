import { createContext, use, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Button } from "../../ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface FormSheetProps {
  /**
   * The control that opens the panel (usually the list's primary "Nuevo …" button). Omit it when
   * the URL owns the panel (`open` from a search param, e.g. W64 `?editor=<code>`).
   */
  trigger?: ReactNode;
  title: string;
  /** One line under the title: what the form creates. */
  description?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * The form holds unsaved input (RHF `formState.isDirty`). A form rendered inside the panel can
   * report it instead with `useFormSheetDirty`.
   */
  isDirty?: boolean;
  /** A `FormLayout surface="plain"`: its `FormFooter` sticks to the bottom of the panel. */
  children: ReactNode;
  /** `wide` for forms with a map (W44/W45 permit zone): the label column fits beside the fields. */
  size?: "default" | "wide";
}

interface FormSheetControl {
  reportDirty: (isDirty: boolean) => void;
  requestClose: () => void;
}

const FormSheetContext = createContext<FormSheetControl | null>(null);

/** A form inside a `FormSheet` reports its unsaved input, so closing the panel asks first. */
export function useFormSheetDirty(isDirty: boolean) {
  const control = use(FormSheetContext);
  useEffect(() => {
    control?.reportDirty(isDirty);
  }, [control, isDirty]);
  useEffect(
    () => () => {
      control?.reportDirty(false);
    },
    [control],
  );
}

/**
 * A form's own "Cancelar"/"Cerrar" handler: inside a `FormSheet` it goes through the panel (which
 * asks before discarding input); elsewhere it is `fallback`.
 */
export function useFormSheetClose(fallback: () => void): () => void {
  return use(FormSheetContext)?.requestClose ?? fallback;
}

/** "Cancelar" in the footer of a form inside a `FormSheet`: closes the panel, before the action. */
export function FormSheetCancel() {
  const { t } = useTranslation();
  return (
    <SheetClose asChild>
      <Button variant="secondary">{t("common.actions.cancel")}</Button>
    </SheetClose>
  );
}

function DiscardConfirm(props: { open: boolean; onKeep: () => void; onDiscard: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onKeep();
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("kit.formSheet.discardTitle")}</DialogTitle>
          <DialogDescription>{t("kit.formSheet.discardBody")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="tertiary" onClick={props.onDiscard}>
            {t("kit.formSheet.discard")}
          </Button>
          <Button onClick={props.onKeep}>{t("kit.formSheet.keep")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Stable for the forms inside (their effects depend on it); the close reads the latest state. */
function useStableControl(
  reportDirty: (isDirty: boolean) => void,
  change: (next: boolean) => void,
): FormSheetControl {
  const latest = useRef(change);
  useEffect(() => {
    latest.current = change;
  });
  const [control] = useState<FormSheetControl>(() => ({
    reportDirty,
    requestClose: () => {
      latest.current(false);
    },
  }));
  return control;
}

/** Open state (controlled or own) and the guarded close: dirty input asks before it is lost. */
function useGuardedOpen(props: FormSheetProps) {
  const [ownOpen, setOwnOpen] = useState(false);
  const [reported, setReported] = useState(false);
  const [isConfirming, setConfirming] = useState(false);
  const isDirty = props.isDirty === true || reported;
  const commit = (next: boolean) => {
    if (props.open === undefined) setOwnOpen(next);
    props.onOpenChange?.(next);
  };
  const change = (next: boolean) => {
    if (!next && isDirty) setConfirming(true);
    else commit(next);
  };
  const control = useStableControl(setReported, change);
  return {
    isOpen: props.open ?? ownOpen,
    isDirty,
    isConfirming,
    change,
    control,
    keep: () => {
      setConfirming(false);
    },
    discard: () => {
      setConfirming(false);
      setReported(false);
      commit(false);
    },
  };
}

function panelClass(size: FormSheetProps["size"]) {
  return cn(
    // Same variant as the shadcn sheet (`data-[side=right]:…`), or its 24rem cap wins.
    "gap-0 border-l border-line bg-surface p-0 shadow-overlay data-[side=right]:w-full",
    size === "wide" ? "data-[side=right]:sm:max-w-4xl" : "data-[side=right]:sm:max-w-xl",
  );
}

/**
 * The in-panel create/edit form of a list (#452): a modal side panel beside the list, so the
 * list keeps its filters and scroll. Esc closes it and focus returns to the trigger. With unsaved
 * input an overlay click does nothing, and Esc, "Cancelar" or the close button ask first.
 */
export function FormSheet(props: FormSheetProps) {
  const { trigger, title, description, children } = props;
  const sheet = useGuardedOpen(props);
  return (
    <Sheet open={sheet.isOpen} onOpenChange={sheet.change}>
      {trigger !== undefined && <SheetTrigger asChild>{trigger}</SheetTrigger>}
      <SheetContent
        side="right"
        closeLabel="kit.formSheet.close"
        onInteractOutside={(event) => {
          if (sheet.isDirty) event.preventDefault();
        }}
        className={panelClass(props.size)}
      >
        <SheetHeader className="gap-1 border-b border-line px-6 pt-6 pb-4">
          <SheetTitle className="pr-8 text-lg leading-7 font-semibold text-ink">{title}</SheetTitle>
          {description && (
            <SheetDescription className="text-label text-ink-2">{description}</SheetDescription>
          )}
        </SheetHeader>
        <FormSheetContext value={sheet.control}>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </FormSheetContext>
        <DiscardConfirm open={sheet.isConfirming} onKeep={sheet.keep} onDiscard={sheet.discard} />
      </SheetContent>
    </Sheet>
  );
}
