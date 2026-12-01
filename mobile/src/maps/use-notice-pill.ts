import { useEffect, useState } from "react";

/** Expanded/dismissed state of the notice pill; a `reveal` change opens it, a `collapse` change folds it. */
export function useNoticePill(reveal: number, collapse: number) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [isExpanded, setExpanded] = useState(false);
  useEffect(() => {
    if (reveal === 0) return;
    setDismissed(null);
    setExpanded(true);
  }, [reveal]);
  useEffect(() => {
    // The camera moves: the card must not cover the point it flies to.
    if (collapse !== 0) setExpanded(false);
  }, [collapse]);
  return {
    dismissed,
    isExpanded,
    dismiss: setDismissed,
    fold: () => {
      setExpanded(false);
    },
    unfold: () => {
      setExpanded(true);
    },
  };
}
