import { useTranslation } from "react-i18next";
import { TableCell, TableRow } from "@/components/ui/table";
import { useLanguage } from "../i18n/use-language";
import { W53FigureLink } from "./W53FigureLink";
import { W53MetricValue } from "./W53MetricValue";
import type { W53Block } from "./w53-query";

const FIELDS = ["counted", "positive", "eggs", "excluded", "missing_count"] as const;

export function W53BlockRow({ block }: { block: W53Block }) {
  const { language } = useLanguage();
  const { t } = useTranslation();
  const number = new Intl.NumberFormat(language);
  return (
    <TableRow>
      <TableCell className="sticky left-0 bg-surface">
        <W53FigureLink block={block} className="font-medium text-action underline">
          {block.block_code}
        </W53FigureLink>
      </TableCell>
      {FIELDS.map((field) => (
        <TableCell key={field} className="text-right tabular-nums">
          <W53FigureLink block={block} className="text-action underline">
            {number.format(block[field])}
          </W53FigureLink>
        </TableCell>
      ))}
      <TableCell className="text-right tabular-nums">
        <W53FigureLink block={block} className="text-action underline">
          <W53MetricValue metric={block.eggs_per_counted} />
        </W53FigureLink>
        {block.eggs_per_counted.reason === "zero_denominator" && (
          <p className="mt-1 max-w-52 text-xs text-ink-2">{t("analytics.w53.zeroDenominator")}</p>
        )}
      </TableCell>
    </TableRow>
  );
}
