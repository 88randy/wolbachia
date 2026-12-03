import type { ReactNode } from "react";
import { HowToButton } from "../../tutorials/HowToButton";

export interface PageHeaderProps {
  title: ReactNode;
  /** One line that says what the page is for (≤ 75 characters per line). */
  description?: ReactNode;
  /** Page actions, the primary one last. */
  actions?: ReactNode;
}

/** The header of the list, area-home and form templates. Record pages use `RecordPage`. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div className="flex min-w-[min(100%,24rem)] flex-1 flex-col gap-1">
        <h1 className="m-0 text-2xl leading-8 font-semibold tracking-tight text-ink">{title}</h1>
        {description && <p className="m-0 max-w-prose text-label text-ink-2">{description}</p>}
      </div>
      <div className="flex max-w-full flex-wrap items-end gap-2 empty:hidden">
        <HowToButton />
        {actions}
      </div>
    </header>
  );
}
