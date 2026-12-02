import type { ReactNode } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

interface QuickViewProps {
  open: boolean;
  onClose: () => void;
  /** Human code of the record, the sheet title. */
  code: string;
  /** What the record is, read before the code. */
  kind: ReactNode;
  status?: ReactNode;
  /** Facts and the latest activity (`FactList`, `Timeline`). */
  children: ReactNode;
  /** "Open record" (full page) and at most one quick action. */
  actions: ReactNode;
}

function QuickViewHeader({ code, kind, status }: Pick<QuickViewProps, "code" | "kind" | "status">) {
  return (
    <SheetHeader className="gap-1 border-b border-line px-6 pt-6 pb-4">
      <SheetDescription className="text-label text-ink-2">{kind}</SheetDescription>
      <div className="flex flex-wrap items-center gap-3 pr-8">
        <SheetTitle className="font-mono text-xl leading-7 font-semibold text-ink">
          {code}
        </SheetTitle>
        {status}
      </div>
    </SheetHeader>
  );
}

/**
 * The side panel of the list template (shadcn `Sheet`, from the dashboard-01 table viewer): the
 * row's facts beside the list, which keeps its filters, scroll and clicks. Esc and Back close it.
 */
export function QuickView({ open, onClose, children, actions, ...header }: QuickViewProps) {
  return (
    // Non-modal: no scrim and no focus trap, so the list stays readable and clickable; a click
    // on another row only changes `?peek=` and the panel follows it.
    <Sheet
      modal={false}
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent
        side="right"
        className="w-full gap-0 border-l border-line bg-surface shadow-overlay focus-visible:shadow-overlay! focus-visible:outline-none! sm:max-w-md"
        // Focus the panel itself, not its first tooltip trigger, so Escape closes it at once.
        onInteractOutside={(event) => {
          event.preventDefault();
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <QuickViewHeader {...header} />
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        <SheetFooter className="flex-row justify-end gap-2 border-t border-line px-6 py-4">
          {actions}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
