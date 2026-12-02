import type { ReactNode } from "react";
import { InfoHint } from "../../ui/InfoHint";

interface FigureTileProps {
  /** Short name of the figure; part of the link's accessible name. */
  label: ReactNode;
  /** The formatted number ("—" when unavailable). */
  value: ReactNode;
  unit?: ReactNode;
  /** Compact signed change against the previous period (its full text in a tooltip). */
  delta?: ReactNode;
  /** Time basis or definition: an (i) tooltip on the label row, never a paragraph. */
  hint?: string;
  /**
   * Wraps label and value in the link to the list behind the figure. The link covers the whole
   * tile (stretched); secondary links in `children` stay clickable above it.
   */
  link?: (body: ReactNode, className: string) => ReactNode;
  /** Parts, interval or exclusions: one quiet line each, above the tile link. */
  children?: ReactNode;
}

const TILE =
  "relative flex min-w-0 flex-col gap-0.5 rounded-xl border border-line bg-surface px-3 py-2.5 shadow-card has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-action has-[a:focus-visible]:ring-offset-2";
const BODY = "flex min-w-0 flex-col gap-0.5 text-ink no-underline";
const STRETCHED = `${BODY} outline-none after:absolute after:inset-0 after:rounded-xl hover:[&_[data-value]]:underline focus-visible:[&_[data-value]]:underline`;

function TileBody({ label, value, unit }: Pick<FigureTileProps, "label" | "value" | "unit">) {
  return (
    <>
      <div className="line-clamp-2 pr-7 text-caption font-medium text-ink-2">{label}</div>
      <div className="flex items-baseline gap-1.5">
        <span data-value className="font-mono text-lg leading-7 font-semibold tabular-nums">
          {value}
        </span>
        {unit && <span className="text-caption text-ink-2">{unit}</span>}
      </div>
    </>
  );
}

/** One headline figure: small label, mono value, compact delta; the whole tile opens its list. */
export function FigureTile({ hint, delta, link, children, ...body }: FigureTileProps) {
  const content = <TileBody {...body} />;
  return (
    <li className={TILE}>
      {link ? link(content, STRETCHED) : <div className={BODY}>{content}</div>}
      {hint && (
        <span className="absolute top-1.5 right-1.5 z-10">
          <InfoHint text={hint} />
        </span>
      )}
      {(Boolean(delta) || Boolean(children)) && (
        <div className="relative z-10 flex min-w-0 flex-col gap-0.5 text-caption text-ink-2">
          {delta}
          {children}
        </div>
      )}
    </li>
  );
}
