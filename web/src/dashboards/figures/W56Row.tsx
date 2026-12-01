/* eslint-disable max-lines-per-function -- presentational JSX of a screen; splitting it into one-use fragments would hurt readability. */
import { TableCell, TableRow } from "@/components/ui/table";
import type { FigureComparisonRow } from "./figure-query";
import { FigureValue } from "./FigureValue";
import { W56Delta } from "./W56Delta";

const RIGHT = "text-right align-top";

export function W56Row({
  row,
  byQuadrant,
  ratio,
}: {
  row: FigureComparisonRow;
  byQuadrant: boolean;
  ratio: boolean;
}) {
  return (
    <TableRow>
      <th scope="row" className="p-2 text-left font-medium align-top">
        {byQuadrant ? row.quadrant_code : row.center_name}
      </th>
      {byQuadrant && <TableCell className="align-top">{row.center_name}</TableCell>}
      {ratio && (
        <>
          <TableCell className={RIGHT}>
            <FigureValue figure={row.figure} part="denominator" />
          </TableCell>
          <TableCell className={RIGHT}>
            <FigureValue figure={row.figure} part="numerator" />
          </TableCell>
        </>
      )}
      <TableCell className={`${RIGHT} font-semibold`}>
        <FigureValue figure={row.figure} />
      </TableCell>
      <TableCell className={RIGHT}>
        <FigureValue figure={row.previous_figure} />
      </TableCell>
      <TableCell className={RIGHT}>
        <W56Delta row={row} />
      </TableCell>
    </TableRow>
  );
}
