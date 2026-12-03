import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Button } from "../../ui/Button";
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
  /** A `FormLayout surface="plain"`: its `FormFooter` sticks to the bottom of the panel. */
  children: ReactNode;
  /** `wide` for forms with a map (W44/W45 permit zone): the label column fits beside the fields. */
  size?: "default" | "wide";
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

/**
 * The in-panel create/edit form of a list (#452): a modal side panel beside the list, so the
 * list keeps its filters and scroll. Esc closes it and focus returns to the trigger.
 */
export function FormSheet({ trigger, title, description, children, ...state }: FormSheetProps) {
  return (
    <Sheet open={state.open} onOpenChange={state.onOpenChange}>
      {trigger !== undefined && <SheetTrigger asChild>{trigger}</SheetTrigger>}
      <SheetContent
        side="right"
        className={cn(
          // Same variant as the shadcn sheet (`data-[side=right]:…`), or its 24rem cap wins.
          "gap-0 border-l border-line bg-surface p-0 shadow-overlay data-[side=right]:w-full",
          state.size === "wide"
            ? "data-[side=right]:sm:max-w-4xl"
            : "data-[side=right]:sm:max-w-xl",
        )}
      >
        <SheetHeader className="gap-1 border-b border-line px-6 pt-6 pb-4">
          <SheetTitle className="pr-8 text-lg leading-7 font-semibold text-ink">{title}</SheetTitle>
          {description && (
            <SheetDescription className="text-label text-ink-2">{description}</SheetDescription>
          )}
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
