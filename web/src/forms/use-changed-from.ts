import { useState } from "react";

/**
 * Whether a plain-state draft differs from its first render: the `isDirty` of forms kept in
 * `useState` (RHF forms use `formState.isDirty`). `draft` must be JSON-serializable.
 */
export function useChangedFrom(draft: unknown): boolean {
  const [initial] = useState(() => JSON.stringify(draft));
  return JSON.stringify(draft) !== initial;
}
