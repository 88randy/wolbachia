import { useId } from "react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SectionProps {
  title: ReactNode;
  /** One short line under the title. */
  description?: ReactNode;
  /** Small controls on the right of the header (a link, a toggle). */
  actions?: ReactNode;
  children: ReactNode;
  /** `flush` removes the body padding (maps and tables that touch the card edges). */
  inset?: "padded" | "flush";
}

/** A titled card: the one surface of the kit (white, large radius, soft shadow). */
export function Section({ title, description, actions, children, inset = "padded" }: SectionProps) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-card"
    >
      <header className="flex items-start justify-between gap-4 px-5 pt-4 pb-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={id} className="m-0 text-sm leading-6 font-semibold text-ink">
            {title}
          </h2>
          {description && <p className="m-0 text-label text-ink-2">{description}</p>}
        </div>
        {actions && <div className="flex flex-none items-center gap-2">{actions}</div>}
      </header>
      <div className={cn("min-w-0", inset === "padded" ? "px-5 pb-5" : "border-t border-line")}>
        {children}
      </div>
    </section>
  );
}
