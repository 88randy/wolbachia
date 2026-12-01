/* eslint jsx-a11y/no-noninteractive-tabindex: ["error", {"roles": ["region"]}] -- Named scroll regions must be keyboard-scrollable (WCAG 2.1.1). */
import type { ReactNode } from "react";

interface ScrollRegionProps {
  label: string;
  className?: string;
  children: ReactNode;
}

/** A named native scroll container stays reachable with the keyboard. */
export function ScrollRegion({ label, className, children }: ScrollRegionProps) {
  return (
    <div className={className} role="region" tabIndex={0} aria-label={label}>
      {children}
    </div>
  );
}
