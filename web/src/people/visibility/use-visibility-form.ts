import { useState } from "react";
import { knownParts, shownParts } from "./visibility-parts";
import type { PartCode, Visibility, VisibilityLevel } from "./visibility-parts";

function toggled(list: readonly PartCode[], part: PartCode, isOn: boolean): PartCode[] {
  return isOn ? [...list, part] : list.filter((item) => item !== part);
}

/** The editable choice, started from the current setting; key the caller by revision to restart it. */
export function useVisibilityForm(current: Visibility) {
  const available = knownParts(current.available_parts);
  const always = knownParts(current.always_visible_parts);
  const [level, setLevel] = useState<VisibilityLevel>(current.level);
  const [chosen, setChosen] = useState<PartCode[]>(() =>
    knownParts(current.parts).filter((part) => !always.includes(part)),
  );
  const [hasAttempted, setHasAttempted] = useState(false);
  const parts = level === "selected" ? available.filter((part) => chosen.includes(part)) : [];
  return {
    available,
    always,
    level,
    chosen,
    isMissing: level === "selected" && chosen.length === 0,
    hasAttempted,
    shown: shownParts({ level, selected: chosen, available, always }),
    setLevel,
    markAttempted: () => {
      setHasAttempted(true);
    },
    toggle: (part: PartCode, isOn: boolean) => {
      setChosen((previous) => toggled(previous, part, isOn));
    },
    draft: () => ({ revision: current.revision, level, parts }),
  };
}
export type VisibilityForm = ReturnType<typeof useVisibilityForm>;
