import type { MessageKey } from "@wolbachia/i18n";
import type { Schemas } from "@wolbachia/api-client";
import { todayIn } from "../../../format/time-zone";

export interface DraftLine {
  /** Stable React key of the row. */
  key: string;
  /** Exact lot/piece/unit choice, empty until chosen. */
  choiceId: string;
  quantity: string;
}
export interface TransferDraft {
  originId: string;
  destinationId: string;
  lines: DraftLine[];
}
export type StockChoice = Schemas["TransferPreparationStock"];
/** Internal selection identity; only retained human labels are rendered. */
export function choiceKey(choice: StockChoice): string {
  return JSON.stringify([choice.lot_id, choice.piece_id, choice.unit_version_id]);
}

const MICRO = 6;
/** Exact decimal to integer micro-units, so stock is never compared as a float. */
export function toMicro(value: string): bigint | undefined {
  const match = /^(\d+)(?:\.(\d{1,6}))?$/.exec(value.trim());
  if (!match) return undefined;
  const fraction = (match[2] ?? "").padEnd(MICRO, "0");
  return BigInt(match[1] ?? "0") * 10n ** BigInt(MICRO) + BigInt(fraction);
}

/** A piece goes whole; a lot starts at everything that is available (the person can lower it). */
export function defaultQuantity(choice: StockChoice): string {
  if (choice.piece_id) return "1";
  const available = toMicro(choice.available);
  if (available === undefined || available <= 0n) return "";
  return choice.available.includes(".") ? choice.available.replace(/\.?0+$/, "") : choice.available;
}

/** The draft with the choice listed (the empty starter row is filled first); undefined if already listed. */
export function withChoice(draft: TransferDraft, choice: StockChoice): TransferDraft | undefined {
  const id = choiceKey(choice);
  if (draft.lines.some((line) => line.choiceId === id)) return undefined;
  const empty = draft.lines.find((line) => !line.choiceId);
  const filled = {
    key: empty?.key ?? crypto.randomUUID(),
    choiceId: id,
    quantity: defaultQuantity(choice),
  };
  return {
    ...draft,
    lines: empty
      ? draft.lines.map((line) => (line === empty ? filled : line))
      : [...draft.lines, filled],
  };
}

export function newLine(): DraftLine {
  return { key: crypto.randomUUID(), choiceId: "", quantity: "" };
}

/** A readable, unique folio: T-YYMMDD-XXXX. The person never types it. */
export function newFolio(timeZone: string, now = new Date()): string {
  const day = todayIn(timeZone, now).slice(2).replaceAll("-", "");
  return `T-${day}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
}

function lineBlocker(line: DraftLine, stock: ReadonlyMap<string, StockChoice>) {
  const choice = stock.get(line.choiceId);
  const quantity = toMicro(line.quantity);
  if (!choice || quantity === undefined || quantity <= 0n)
    return "transfers.new.blocker.items" as const;
  if (choice.blocked_by.length > 0) return "transfers.new.blockerSafety" as const;
  if (choice.piece_id && quantity !== 1_000_000n) return "transfers.new.blockerPiece" as const;
  const available = toMicro(choice.available);
  return available !== undefined && quantity > available
    ? ("transfers.new.blocker.tooMuch" as const)
    : undefined;
}

/** What still stops the shipment from being prepared, in plain words. */
export function draftBlockers(
  draft: TransferDraft,
  stock: ReadonlyMap<string, StockChoice>,
): MessageKey[] {
  const keys: MessageKey[] = [];
  if (!draft.originId) keys.push("transfers.new.blocker.origin");
  if (!draft.destinationId) keys.push("transfers.new.blocker.destination");
  if (draft.originId && draft.originId === draft.destinationId)
    keys.push("transfers.new.blocker.same");
  const found = draft.lines.map((line) => lineBlocker(line, stock));
  const choiceIds = draft.lines.map((line) => line.choiceId).filter(Boolean);
  const pieceIds = draft.lines.flatMap((line) => {
    const piece = stock.get(line.choiceId)?.piece_id;
    return piece ? [piece] : [];
  });
  if (found.some(Boolean) || draft.lines.length === 0)
    keys.push(found.find(Boolean) ?? "transfers.new.blocker.items");
  if (new Set(choiceIds).size !== choiceIds.length || new Set(pieceIds).size !== pieceIds.length)
    keys.push("transfers.new.blocker.repeated");
  return [...new Set(keys)];
}

export function prepareBody(
  folio: string,
  draft: TransferDraft,
  stock: ReadonlyMap<string, StockChoice>,
): Schemas["PrepareTransferRequest"] {
  return {
    code: folio,
    origin_id: draft.originId,
    destination_id: draft.destinationId,
    lines: draft.lines.map((line) => {
      const choice = stock.get(line.choiceId);
      if (!choice) throw new Error("Transfer choice is unavailable");
      return {
        lot_id: choice.lot_id,
        piece_id: choice.piece_id,
        unit_version_id: choice.unit_version_id,
        quantity: line.quantity.trim(),
      };
    }),
  };
}
