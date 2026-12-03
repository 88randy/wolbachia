import { createContext, use, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { PEEK_PARAM } from "../../data-table/table-state";
import { useClosePeek, usePeek } from "./use-peek";

interface QuickViewProps {
  /** What the record is ("Incidente"), read before the code. */
  kind: ReactNode;
  /** Renders the record in `?peek=<code>`: a `QuickViewPanel` with its status, facts and actions. */
  children: (code: string) => ReactNode;
}

function preventDefault(event: Event) {
  event.preventDefault();
}

const PeekContext = createContext<{ code: string; kind: ReactNode } | null>(null);

/** A link that opens `code` in the quick view (row link, code cell or quick-view button). */
function peekLinkTo(code: string): HTMLElement | null {
  for (const link of document.querySelectorAll<HTMLAnchorElement>(`a[href*="${PEEK_PARAM}="]`)) {
    if (new URL(link.href).searchParams.get(PEEK_PARAM) === code) return link;
  }
  return null;
}

/** Gives focus back on close to the control that opened the panel, or else to a link to it. */
function useOpener(code: string | undefined) {
  const opener = useRef<HTMLElement | null>(null);
  const opened = useRef<string | undefined>(undefined);
  // Layout effect: runs before the sheet's own autofocus moves focus into the panel.
  useLayoutEffect(() => {
    if (code === undefined || opened.current !== undefined) return;
    opened.current = code;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [code]);
  return (event: Event) => {
    const first = opened.current;
    opened.current = undefined;
    // The row may re-render while the panel is open (the URL changed): find its link again.
    const target = opener.current?.isConnected ? opener.current : first && peekLinkTo(first);
    if (!target) return;
    event.preventDefault();
    target.focus();
  };
}

/**
 * The side panel of the list template (shadcn `Sheet`, from the dashboard-01 table viewer): the
 * record in `?peek=<code>` beside the list, which keeps its filters, scroll and clicks. The URL
 * owns it: a row link opens it, Esc and Back close it, and focus returns to the row.
 */
export function QuickView({ kind, children }: QuickViewProps) {
  const peek = usePeek();
  const closePeek = useClosePeek();
  const restoreFocus = useOpener(peek.code);
  return (
    // Non-modal: no scrim and no focus trap, so the list stays readable and clickable; a click
    // on another row only changes `?peek=` and the panel follows it.
    <Sheet
      modal={false}
      open={peek.code !== undefined}
      onOpenChange={(next) => {
        if (!next) closePeek();
      }}
    >
      <SheetContent
        side="right"
        className="w-full gap-0 border-l border-line bg-surface shadow-overlay focus-visible:shadow-overlay! focus-visible:outline-none! sm:max-w-md"
        onInteractOutside={preventDefault}
        // Focus the panel itself, not its first tooltip trigger, so Escape closes it at once.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={restoreFocus}
      >
        {peek.code !== undefined && (
          <PeekContext value={{ code: peek.code, kind }}>{children(peek.code)}</PeekContext>
        )}
      </SheetContent>
    </Sheet>
  );
}

interface QuickViewPanelProps {
  /** The panel title when the `?peek=` value is not the record's human code (e.g. a UUID). */
  title?: ReactNode;
  /** `<StatusBadge>` of the record, next to its code. */
  status?: ReactNode;
  /** One line under the code (what it is part of, when). */
  description?: ReactNode;
  /** Facts and the latest activity (`FactList`, `Timeline`), or the loading / not-found state. */
  children: ReactNode;
  /** "Open record" (full page) and at most one quick action. */
  actions?: ReactNode;
}

/** The content of a `QuickView`: header (kind, code, status), scrolling body and action footer. */
export function QuickViewPanel(props: QuickViewPanelProps) {
  const { title, status, description, children, actions } = props;
  const peek = use(PeekContext);
  if (peek === null) throw new Error("QuickViewPanel renders inside a QuickView.");
  return (
    <>
      <SheetHeader className="gap-1 border-b border-line px-6 pt-6 pb-4">
        <SheetDescription className="text-label text-ink-2">{peek.kind}</SheetDescription>
        <div className="flex flex-wrap items-center gap-3 pr-8">
          <SheetTitle className="min-w-0 font-mono [overflow-wrap:anywhere] text-xl leading-7 font-semibold text-ink">
            {title ?? peek.code}
          </SheetTitle>
          {status}
        </div>
        {description && <p className="m-0 text-label text-ink-2">{description}</p>}
      </SheetHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
      {actions && (
        <SheetFooter className="flex-row justify-end gap-2 border-t border-line px-6 py-4">
          {actions}
        </SheetFooter>
      )}
    </>
  );
}
