import { readScan } from "./scan-label";

/** A scanner types a printed label (`wbf:1:lot:L-0001`) into a search: look up its code. */
export function scannedCode(query: string): string {
  const reading = readScan(query);
  return reading.form === "label" && reading.ref.by === "code" ? reading.ref.code : query.trim();
}
