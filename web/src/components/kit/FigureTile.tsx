import type { ReactNode } from "react";

interface FigureTileProps {
  label: ReactNode;
  /** The formatted number ("—" when unavailable); may itself be a link to the list behind it. */
  value: ReactNode;
  unit?: ReactNode;
  /** Signed change against the previous period, with text (never color alone). */
  delta?: ReactNode;
  /**
   * Wraps label, value and unit in the link to the list behind the figure, so the link is named by
   * its label. Use it instead of a value link when the whole figure has one destination.
   */
  link?: (body: ReactNode, className: string) => ReactNode;
  /** Reason, parts, exclusions or time basis, in quiet text under the value. */
  children?: ReactNode;
}

const BODY = "flex min-w-0 flex-col gap-1 text-ink no-underline";

/** One headline figure: small label, large mono value, delta and notes. */
export function FigureTile({ label, value, unit, delta, link, children }: FigureTileProps) {
  const body = (
    <>
      <span className="text-caption font-medium text-ink-2">{label}</span>
      <span className="flex flex-wrap items-baseline gap-1.5">
        <span className="font-mono text-xl leading-7 font-semibold tabular-nums">{value}</span>
        {unit && <span className="text-caption text-ink-2">{unit}</span>}
      </span>
    </>
  );
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-surface px-4 py-3 shadow-card">
      {link ? (
        link(body, `${BODY} rounded-lg hover:text-action-strong`)
      ) : (
        <div className={BODY}>{body}</div>
      )}
      {delta}
      {children}
    </li>
  );
}
