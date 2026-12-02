import type { ReactNode, SubmitEventHandler } from "react";

interface FormLayoutProps {
  /** Accessible name of the form (usually the page title). */
  label: string;
  onSubmit: SubmitEventHandler<HTMLFormElement>;
  /** Notices that apply to the whole form (restored draft, failed save), above the sections. */
  notices?: ReactNode;
  /** `FormSection`s, separated by hairlines. */
  children: ReactNode;
  /** `FormFooter`: stays visible at the bottom of the window while the form scrolls. */
  footer: ReactNode;
}

/** Template 3b, Form: one card of sections with aligned labels and a sticky action footer. */
export function FormLayout({ label, onSubmit, notices, children, footer }: FormLayoutProps) {
  return (
    <form
      aria-label={label}
      noValidate
      onSubmit={onSubmit}
      className="min-w-0 rounded-2xl border border-line bg-surface shadow-card"
    >
      {notices && <div className="flex flex-col gap-3 px-6 pt-6">{notices}</div>}
      <div className="flex flex-col divide-y divide-line">{children}</div>
      {footer}
    </form>
  );
}
