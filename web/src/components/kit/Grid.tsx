import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { GAPS } from "./Stack";
import type { Gap } from "./Stack";

const COLUMNS = {
  2: "@xl:grid-cols-2",
  3: "@xl:grid-cols-2 @4xl:grid-cols-3",
  4: "@xl:grid-cols-2 @5xl:grid-cols-4",
} as const;

/** Equal columns that follow the container width (not the window), so rails and dialogs work too. */
export function Grid({
  columns = 3,
  gap = "md",
  children,
}: {
  columns?: keyof typeof COLUMNS;
  gap?: Gap;
  children: ReactNode;
}) {
  return (
    <div className="@container min-w-0">
      <div className={cn("grid min-w-0 grid-cols-1 items-start", GAPS[gap], COLUMNS[columns])}>
        {children}
      </div>
    </div>
  );
}
