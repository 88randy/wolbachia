import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Gaps of the spacing scale only (8 px grid: 8, 12, 16, 24, 32). */
export const GAPS = { xs: "gap-2", sm: "gap-3", md: "gap-4", lg: "gap-6", xl: "gap-8" } as const;
export type Gap = keyof typeof GAPS;

/** Vertical flow with one gap from the spacing scale. */
export function Stack({ gap = "md", children }: { gap?: Gap; children: ReactNode }) {
  return <div className={cn("flex min-w-0 flex-col", GAPS[gap])}>{children}</div>;
}
