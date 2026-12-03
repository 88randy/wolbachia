import { useRef, useState } from "react";
import { MAIN_ID } from "../../shell/ids";

/**
 * Open state of scan mode. Esc and an outside click return focus to the scan button; after a
 * record was opened the page takes the focus instead, as the palette jump does.
 */
export function useAreaScanOpen() {
  const [isOpen, setOpen] = useState(false);
  const isOpened = useRef(false);
  return {
    isOpen,
    setOpen,
    onOpened: () => {
      isOpened.current = true;
      setOpen(false);
    },
    onCloseAutoFocus: (event: Event) => {
      if (!isOpened.current) return;
      isOpened.current = false;
      event.preventDefault();
      document.getElementById(MAIN_ID)?.focus();
    },
  };
}
