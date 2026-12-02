import type { ReactNode } from "react";

/**
 * Two field columns when there is room, one when not. Labels sit above controls, so every row
 * shares one label line and one control line. A field that needs the full width wraps itself in
 * `<div className="col-span-full">`.
 */
export function FieldGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container min-w-0">
      <div className="grid min-w-0 grid-cols-1 items-start gap-x-4 gap-y-5 @lg:grid-cols-2">
        {children}
      </div>
    </div>
  );
}
