import type { ReactNode, SubmitEventHandler } from "react";
import { cn } from "@/lib/utils";

interface FormLayoutProps {
  /** Accessible name of the form (usually the page title). */
  label: string;
  onSubmit: SubmitEventHandler<HTMLFormElement>;
  /** Notices that apply to the whole form (restored draft, failed save), above the sections. */
  notices?: ReactNode;
  /** A wizard's `FormSteps` header ("Paso 2 de 3"), above the notices. */
  steps?: ReactNode;
  /** `FormSection`s, separated by hairlines. */
  children: ReactNode;
  /** `FormFooter`: stays visible at the bottom of the window while the form scrolls. */
  footer: ReactNode;
  /** `card` on a page; `plain` inside a panel that is already a surface (`FormSheet`). */
  surface?: "card" | "plain";
}

/** Template 3b, Form: one card of sections with aligned labels and a sticky action footer. */
export function FormLayout(props: FormLayoutProps) {
  const { label, onSubmit, notices, steps, children, footer, surface = "card" } = props;
  return (
    <form
      aria-label={label}
      noValidate
      onSubmit={onSubmit}
      className={cn(
        "min-w-0 bg-surface",
        surface === "card" && "rounded-2xl border border-line shadow-card",
      )}
    >
      {steps}
      {notices && <div className="flex flex-col gap-3 px-6 pt-6">{notices}</div>}
      <div className="flex flex-col divide-y divide-line">{children}</div>
      {footer}
    </form>
  );
}
