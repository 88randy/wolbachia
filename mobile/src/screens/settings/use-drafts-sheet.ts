import { useCallback, useState } from "react";

/**
 * The unfinished-drafts sheet is shared by the pending-work card and the sign-out block. `revision`
 * grows each time a draft was discarded, so whoever counted pending work counts it again.
 */
export function useDraftsSheet(onChanged: () => void) {
  const [isOpen, setIsOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const open = useCallback(() => {
    setIsOpen(true);
  }, []);
  const close = useCallback(() => {
    setIsOpen(false);
  }, []);
  const changed = useCallback(() => {
    onChanged();
    setRevision((value) => value + 1);
  }, [onChanged]);
  return { isOpen, revision, open, close, changed };
}
