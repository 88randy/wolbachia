import { useTranslation } from "react-i18next";
import { TableHead, TableHeader, TableRow } from "@/components/ui/table";

const HEADERS = ["period", "positive", "valid", "n", "value", "interval"] as const;

export function W54TableHead() {
  const { t } = useTranslation();
  return (
    <TableHeader className="sticky top-0 z-10 bg-surface-muted">
      <TableRow>
        {HEADERS.map((key) => (
          <TableHead
            key={key}
            scope="col"
            className="text-right font-mono text-xs tracking-wide text-ink-2 uppercase first:text-left"
          >
            {t(`analytics.w54.${key}`)}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );
}
