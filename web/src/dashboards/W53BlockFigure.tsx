import { useMemo } from "react";
import { useLanguage } from "../i18n/use-language";
import { W53FigureLink } from "./W53FigureLink";
import type { W53Block } from "./w53-query";

interface FigureProps {
  block: W53Block;
  field: "counted" | "positive" | "eggs" | "excluded" | "missing_count";
}

export function W53BlockFigure({ block, field }: FigureProps) {
  const { language } = useLanguage();
  const format = useMemo(() => new Intl.NumberFormat(language), [language]);
  const value = format.format(block[field]);
  if (field === "excluded" || field === "missing_count") return value;
  return (
    <W53FigureLink block={block} className="text-action underline">
      {value}
    </W53FigureLink>
  );
}
