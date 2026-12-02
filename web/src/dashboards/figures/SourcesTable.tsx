/* eslint-disable max-lines-per-function -- presentational JSX of a screen; splitting it into one-use fragments would hurt readability. */
import { useTranslation } from "react-i18next";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollRegion } from "../../ui/ScrollRegion";
import type { SourceEndpoint } from "./figure-link";
import { SourceCell } from "./SourceCell";
import { SOURCE_COLUMNS } from "./source-columns";
import type { SourcePage } from "./sources-query";

export function SourcesTable({ endpoint, page }: { endpoint: SourceEndpoint; page: SourcePage }) {
  const { t } = useTranslation();
  const columns = SOURCE_COLUMNS[endpoint];
  const caption = t("figures.sources.title");
  return (
    <ScrollRegion
      label={caption}
      className="max-h-[32rem] overflow-auto rounded-xl border border-line"
    >
      <Table aria-label={caption}>
        <TableHeader className="sticky top-0 z-10 bg-surface-muted">
          <TableRow>
            {columns.map((column) => (
              <TableHead
                key={column.label}
                scope="col"
                className={column.kind === "number" ? "text-right" : undefined}
              >
                {t(column.label)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {page.rows.map((row) => (
            <TableRow key={row.id}>
              {columns.map((column, index) => (
                <SourceCell
                  key={column.label}
                  kind={column.kind}
                  value={row.cells[index] ?? ""}
                  incidentCode={row.code}
                />
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </ScrollRegion>
  );
}
