import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { W53BlockRow } from "./W53BlockRow";
import type { W53Block } from "./w53-query";

const HEADERS: readonly MessageKey[] = [
  "analytics.w53.block",
  "analytics.w53.counted",
  "analytics.w53.positive",
  "analytics.w53.eggs",
  "analytics.w53.excluded",
  "analytics.w53.missingCount",
  "analytics.w53.average",
];

export function W53BlockTable({ blocks }: { blocks: readonly W53Block[] }) {
  const { t } = useTranslation();
  return (
    <table className="w-full caption-bottom text-sm">
      <caption className="sr-only">{t("analytics.w53.blocksTitle")}</caption>
      <TableHeader className="sticky top-0 z-10 bg-surface-muted [&_th]:font-mono [&_th]:text-xs [&_th]:tracking-wider [&_th]:text-ink-2 [&_th]:uppercase">
        <TableRow>
          {HEADERS.map((header, index) => (
            <TableHead
              key={header}
              scope="col"
              className={index === 0 ? "text-left" : "text-right"}
            >
              {t(header)}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {blocks.map((block) => (
          <W53BlockRow key={block.block_id} block={block} />
        ))}
      </TableBody>
    </table>
  );
}
