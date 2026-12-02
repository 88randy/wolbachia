import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { GAPS } from "./Stack";
import type { Gap } from "./Stack";

const JUSTIFY = { start: "justify-start", between: "justify-between", end: "justify-end" } as const;

/**
 * A wrapping row on one baseline: chips, small controls, meta. Use it instead of leaving a
 * lonely element on its own line.
 */
export function Cluster({
  gap = "xs",
  justify = "start",
  children,
}: {
  gap?: Gap;
  justify?: keyof typeof JUSTIFY;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center", GAPS[gap], JUSTIFY[justify])}>
      {children}
    </div>
  );
}
