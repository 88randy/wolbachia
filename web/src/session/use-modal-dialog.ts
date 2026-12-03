import { useEffect, useRef } from "react";
import type { RefObject } from "react";

/**
 * Opens the `<dialog>` it is attached to as a MODAL while the component is mounted: the page
 * behind becomes inert, Tab stays inside, and the browser draws the backdrop. Focus goes to
 * `initialFocus` and returns to where it was when the dialog closes (WCAG 2.4.3).
 */
export function useModalDialog(
  initialFocus: string,
  returnFocusId?: string,
): RefObject<HTMLDialogElement | null> {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return undefined;
    // A dialog opened from a "⋯" menu item gives focus back to that menu's trigger: the item
    // itself is gone by then.
    const active = document.activeElement;
    const menuTrigger = active?.closest('[role="menu"]')?.getAttribute("aria-labelledby");
    const previous = (menuTrigger ? document.getElementById(menuTrigger) : null) ?? active;
    // `showModal()` focuses the first control unless one has `autofocus`; moving focus afterwards
    // blurred that control and fired its blur validation before the user touched it.
    const target = dialog.querySelector<HTMLElement>(initialFocus);
    target?.setAttribute("autofocus", "");
    dialog.showModal();
    target?.focus();
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement) {
        const id = returnFocusId || previous.id;
        const trigger = id ? document.getElementById(id) : previous;
        trigger?.focus();
      }
    };
  }, [initialFocus, returnFocusId]);
  return dialogRef;
}
