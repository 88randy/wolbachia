import { KV_KEYS, KvStore } from "../../db/kv-store.ts";
import type { SqlExecutor } from "../../db/sql.ts";
import { parseQr } from "./domain.ts";

/** One printed label that is not on a trap yet: its QR identity and the short code printed large on it. */
export interface PoolLabel {
  readonly id: string;
  readonly code: string;
}

/** Which printed-label pool: ovitrap labels (`OVT-NNNN`) or bag labels (`B-NNNN`). */
export type LabelKind = "ovitrap" | "bag";

/** Same human bag code the backend accepts (`bag_code` in `ovitrap.check`). */
export const BAG_CODE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,49}$/;

const SHORT_CODE = /^OVT-?0*([0-9]{1,9})$/i;
const CODE_PADDING = 4;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The canonical short code of what a person typed: any case, with or without the dash, with or
 * without leading zeros (`ovt1`, `OVT-01`, `OVT-0001` are the same label). Digits alone are not
 * a code. Anything else is not a short code (it may still be a UUID).
 */
export function normalizeLabelCode(value: string): string | null {
  const match = SHORT_CODE.exec(value.trim());
  if (!match?.[1]) return null;
  const number = Number(match[1]);
  return number > 0 ? `OVT-${String(number).padStart(CODE_PADDING, "0")}` : null;
}

/** The server compares bag codes exactly, so typed input is trimmed and uppercased before it is used or sent. */
export function normalizeBagCode(value: string): string {
  return value.trim().toUpperCase();
}

/** The bag label of a typed short code; null when the code is not in this phone's pool. */
export function findBagLabel(pool: readonly PoolLabel[], value: string): PoolLabel | null {
  const code = normalizeBagCode(value);
  return pool.find((label) => label.code === code) ?? null;
}

/** The label of a typed short code; null when the code is unknown to this phone. */
export function findPoolLabel(pool: readonly PoolLabel[], value: string): PoolLabel | null {
  const code = normalizeLabelCode(value);
  return code === null ? null : (pool.find((label) => label.code === code) ?? null);
}

/**
 * The identity of a new trap's label. A typed short code must be in the downloaded pool; a scanned
 * QR (or typed UUID) is accepted even when the pool does not know it, and the server allocates.
 */
export function resolveLabel(
  value: string,
  isManual: boolean,
  pool: readonly PoolLabel[],
):
  | { readonly id: string; readonly code: string | null }
  | { readonly failure: "invalid" | "unknown" } {
  if (isManual && normalizeLabelCode(value) !== null) {
    const label = findPoolLabel(pool, value);
    return label ?? { failure: "unknown" };
  }
  const id = scannedLabelId(value.trim(), isManual);
  if (!id) return { failure: "invalid" };
  return { id, code: pool.find((label) => label.id === id)?.code ?? null };
}

function scannedLabelId(value: string, isManual: boolean): string | null {
  if (isManual && UUID.test(value)) return value.toLowerCase();
  return parseQr(value, "ovitrap")?.id ?? null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The pool as the server sends it; a malformed row fails the whole read, never half a pool. */
export function readLabelPool(value: unknown, kind: LabelKind = "ovitrap"): readonly PoolLabel[] {
  if (!isRecord(value) || !Array.isArray(value.labels)) throw new Error("Malformed label pool.");
  return value.labels.map((row: unknown) => {
    if (
      !isRecord(row) ||
      typeof row.id !== "string" ||
      !UUID.test(row.id) ||
      typeof row.code !== "string" ||
      !(kind === "bag" ? BAG_CODE.test(row.code) : normalizeLabelCode(row.code) === row.code)
    )
      throw new Error("Malformed label pool.");
    return { id: row.id.toLowerCase(), code: row.code };
  });
}

/** The pool kept on the phone so a typed code resolves without a network. */
export class LabelPoolStore {
  readonly #kv: KvStore;
  readonly #kind: LabelKind;
  readonly #key: string;
  constructor(db: SqlExecutor, kind: LabelKind = "ovitrap") {
    this.#kv = new KvStore(db);
    this.#kind = kind;
    this.#key = kind === "bag" ? KV_KEYS.bagLabels : KV_KEYS.ovitrapLabels;
  }
  async save(pool: readonly PoolLabel[]): Promise<void> {
    await this.#kv.set(this.#key, JSON.stringify(pool));
  }
  async read(): Promise<readonly PoolLabel[]> {
    const raw = await this.#kv.get(this.#key);
    if (raw === null) return [];
    try {
      const stored: unknown = JSON.parse(raw);
      return readLabelPool({ labels: stored }, this.#kind);
    } catch {
      return [];
    }
  }
}
