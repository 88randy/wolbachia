import { useState } from "react";

/** The optional purposes the person turned on; none by default (consent is never preselected). */
export function useGivenPurposes() {
  const [given, setGiven] = useState<ReadonlySet<string>>(new Set());
  const toggle = (code: string) => {
    setGiven((current) => {
      const next = new Set(current);
      if (!next.delete(code)) next.add(code);
      return next;
    });
  };
  return { given, toggle };
}
