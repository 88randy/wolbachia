export const MAX_BULK = 500;
const MAX_CODE = 50;
const MIN_DIGITS = 3;

export interface BulkInput {
  prefix: string;
  start: number;
  quantity: number;
}

/** The exact codes the batch will create: prefix plus a zero-padded running number. */
export function buildCodes({ prefix, start, quantity }: BulkInput): string[] {
  const clean = prefix.trim();
  const valid =
    clean !== "" &&
    Number.isInteger(start) &&
    start >= 0 &&
    Number.isInteger(quantity) &&
    quantity >= 1 &&
    quantity <= MAX_BULK;
  if (!valid) return [];
  const width = Math.max(MIN_DIGITS, String(start + quantity - 1).length);
  const codes = Array.from(
    { length: quantity },
    (_, index) => `${clean}${String(start + index).padStart(width, "0")}`,
  );
  return codes.every((code) => code.length <= MAX_CODE) ? codes : [];
}
