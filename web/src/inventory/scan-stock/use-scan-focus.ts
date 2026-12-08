import { useEffect, useRef } from "react";

/** Keyboard-first: focus is on the location until it is scanned, then on the unit field. */
export function useScanFocus(location: string | undefined) {
  const locationInput = useRef<HTMLInputElement>(null);
  const unitInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    (location === undefined ? locationInput : unitInput).current?.focus();
  }, [location]);
  return { locationInput, unitInput };
}
