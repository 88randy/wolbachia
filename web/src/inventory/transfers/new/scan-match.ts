import type { StockChoice } from "./transfer-draft";

export type ScanMatch =
  | { status: "unknown" }
  | { status: "one"; choice: StockChoice }
  | { status: "ambiguous"; choices: StockChoice[] };

const same = (value: string | null, code: string) =>
  value !== null && value.toLowerCase() === code.toLowerCase();

/**
 * Exact lot or piece code among the server's substring results. The server only lists stock that
 * is at the origin, so anything else (unknown, foreign, another place) is the same neutral answer.
 * shortcut: only the first server page is read (results are ordered by lot code, so an exact
 * code sorts before the longer codes that contain it); upgrade to an exact-code filter if a
 * real catalog proves otherwise.
 */
export function matchScan(code: string, results: readonly StockChoice[]): ScanMatch {
  const found = results.filter(
    (choice) => same(choice.lot_code, code) || same(choice.piece_code, code),
  );
  const [first, ...rest] = found;
  if (first === undefined) return { status: "unknown" };
  return rest.length === 0
    ? { status: "one", choice: first }
    : { status: "ambiguous", choices: found };
}
