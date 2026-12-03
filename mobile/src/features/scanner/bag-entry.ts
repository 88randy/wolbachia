import type { SqlExecutor } from "../../db/sql.ts";
import { parseQr } from "../ovitrap-check/domain.ts";
import { BAG_CODE, findBagLabel, normalizeBagCode } from "../ovitrap-check/label-pool.ts";
import type { PoolLabel } from "../ovitrap-check/label-pool.ts";
import { OvitrapStore } from "../ovitrap-check/store.ts";
import type { LifecycleSourceTurn } from "../ovitrap-lifecycle/types.ts";
import type { ScannerError, ScannerInput } from "./domain.ts";
import { readBagContext } from "./resource-source.ts";

/** What to hand to `OvitrapService.enterBag`, or why the bag cannot be bound. */
export type BagEntry =
  { readonly value: string; readonly label: PoolLabel | null } | { readonly error: ScannerError };

/**
 * A scanned QR or a typed short code that is in the downloaded bag label pool resolves to the same
 * label (both are sent). A typed code outside the pool is bound as is and the server decides; a
 * scanned QR the phone does not know asks for the printed code.
 */
export async function resolveBagEntry(
  env: { readonly db: SqlExecutor; readonly readPool: () => Promise<readonly PoolLabel[]> },
  turn: LifecycleSourceTurn,
  input: ScannerInput,
): Promise<BagEntry> {
  const context = await readBagContext(env.db, turn);
  if (!context) return { error: "unavailable" };
  const { code, label } = candidate(await env.readPool(), context.bags, input);
  if (!code) return { error: "bagCode" };
  if (!BAG_CODE.test(code)) return { error: "invalid" };
  if (await turn.write(() => new OvitrapStore(env.db).isBagReserved(code)))
    return { error: "bagUsed" };
  return { value: input.isManual ? code : input.value, label };
}

/** The code and pool label a camera scan or typed code stands for (code undefined: the phone cannot tell). */
function candidate(
  pool: readonly PoolLabel[],
  bags: readonly { readonly id: string; readonly code: string }[],
  input: ScannerInput,
): { readonly code: string | undefined; readonly label: PoolLabel | null } {
  if (input.isManual)
    return { code: normalizeBagCode(input.value), label: findBagLabel(pool, input.value) };
  const id = parseQr(input.value, "bag")?.id.toLowerCase();
  const label = pool.find((item) => item.id === id) ?? null;
  return { code: label?.code ?? bags.find((bag) => bag.id.toLowerCase() === id)?.code, label };
}
