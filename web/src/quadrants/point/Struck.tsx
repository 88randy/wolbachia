import type { ReactNode } from "react";

/** A cell value of a voided row: struck through, so the row reads as voided with its badge. */
export function Struck({ isVoided, children }: { isVoided: boolean; children: ReactNode }) {
  return <span className={isVoided ? "line-through" : undefined}>{children}</span>;
}
