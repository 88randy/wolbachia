import { useRef, useState } from "react";
import {
  appendScan,
  newReceptionDraft,
  setLineReceived,
  setReading,
  setUnknownNote,
  setUnknownPhoto,
  startCorrection,
} from "./transfer-reception";
import type { ReadingDraft, ReceptionDraft } from "./transfer-reception";
import type { TransferMemory } from "./use-transfer-write";
import type { Transfer } from "./transfer-query";

type Commit = (next: ReceptionDraft) => void;
type Current = { current: ReceptionDraft };

function scanActions(current: Current, commit: Commit) {
  return {
    recordScan: (transfer: Transfer, input: Parameters<typeof appendScan>[2]) => {
      const next = appendScan(transfer, current.current, input);
      commit(next.draft);
      return next.result;
    },
    setReceived: (transfer: Transfer, lineId: string, quantity: string) => {
      const next = setLineReceived(transfer, current.current, { lineId, quantity });
      if (next.result === "accepted") commit(next.draft);
    },
  };
}
/** Unknown labels (note, photo, correction) and the arrival readings of the receipt. */
function observationActions(current: Current, commit: Commit) {
  return {
    noteUnknown: (scanId: string, note: string) => {
      commit(setUnknownNote(current.current, scanId, note));
    },
    photoUnknown: (scanId: string, id: string) => {
      commit(setUnknownPhoto(current.current, scanId, id));
    },
    /** The next scan that matches a line of the manifest replaces this unknown label. */
    correctUnknown: (scanId: string) => {
      commit(startCorrection(current.current, scanId));
    },
    setReadingValue: (key: string, patch: Partial<ReadingDraft>) => {
      commit(setReading(current.current, key, patch));
    },
  };
}
/** Synchronous canonical writes preserve every proof/scan even before React flushes a batch. */
export function useReceptionDraft(memory: TransferMemory) {
  const [draft, setDraft] = useState<ReceptionDraft>(() => memory.reception ?? newReceptionDraft());
  const current = useRef(draft);
  const commit: Commit = (next) => {
    current.current = next;
    memory.reception = next;
    setDraft(next);
  };
  return {
    draft,
    verifySignature: (signature: string) => {
      commit({ ...current.current, signature });
    },
    verifyPhoto: (lineId: string, id: string) => {
      commit({ ...current.current, photos: { ...current.current.photos, [lineId]: id } });
    },
    ...scanActions(current, commit),
    ...observationActions(current, commit),
  };
}
