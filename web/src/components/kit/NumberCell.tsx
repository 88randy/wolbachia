import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useFormatNumber } from "../../format/use-formatters";

interface NumberCellProps {
  value: number;
  /**
   * The list behind the number, its filters in the query string (`{ to, search }`), or the record
   * page that lists them (`{ to, params }`, e.g. the samples of a PCR test).
   */
  link: Pick<LinkProps, "to" | "search" | "params">;
  /** What the filter is, for the accessible name ("centro C-01"). */
  filter: string;
}

/**
 * A count in a table cell: tabular figures, and a link to the filtered list of the records it
 * counts (a 0 still links: the empty list is the answer). Right alignment comes from the column.
 */
export function NumberCell({ value, link, filter }: NumberCellProps) {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  const count = formatNumber(value);
  return (
    <Link
      {...link}
      aria-label={t("kit.numberCell.label", { count, filter })}
      className="font-mono text-action tabular-nums underline-offset-2 hover:underline"
    >
      {count}
    </Link>
  );
}
