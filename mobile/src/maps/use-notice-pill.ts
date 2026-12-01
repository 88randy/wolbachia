import { useEffect, useState } from "react";

/** Expanded/dismissed state of the notice pill; a non-zero `reveal` change opens it again. */
export function useNoticePill(reveal: number) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [isExpanded, setExpanded] = useState(false);
  useEffect(() => {
    if (reveal === 0) return;
    setDismissed(null);
    setExpanded(true);
  }, [reveal]);
  return { dismissed, setDismissed, isExpanded, setExpanded };
}
