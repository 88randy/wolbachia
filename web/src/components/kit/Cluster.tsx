import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { GAPS } from "./Stack";
import type { Gap } from "./Stack";

const JUSTIFY = { start: "justify-start", between: "justify-between", end: "justify-end" } as const;
// Buttons carry `self-start`; on the control line every child sits on the bottom edge.
const ALIGN = { center: "items-center", end: "items-end *:self-end" } as const;

/**
 * A wrapping row on one baseline: chips, small controls, meta. Use it instead of leaving a
 * lonely element on its own line. `align="end"` puts fields and their button on one control
 * line (labels above the fields, the button beside the last control).
 */
export function Cluster({
  gap = "xs",
  justify = "start",
  align = "center",
  children,
}: {
  gap?: Gap;
  justify?: keyof typeof JUSTIFY;
  align?: keyof typeof ALIGN;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-wrap", ALIGN[align], GAPS[gap], JUSTIFY[justify])}>
      {children}
    </div>
  );
}
