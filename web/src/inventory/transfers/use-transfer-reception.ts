import { useEffect } from "react";
import { missingLines, receptionBody } from "./transfer-reception";
import { useTransferWrite } from "./use-transfer-write";
import type { TransferRecordProps } from "./TransferRecord";
import { useReceptionConditions } from "./use-reception-conditions";
import { useReceptionDraft } from "./use-reception-draft";
import { useReceptionScanner } from "./use-reception-scanner";
export function useTransferReception({ scope, transfer, memory }: TransferRecordProps) {
  const reception = useReceptionDraft(memory);
  const scanner = useReceptionScanner(scope, transfer, reception);
  const write = useTransferWrite(scope, memory);
  const conditions = useReceptionConditions(scope, transfer, reception.draft);
  useEffect(() => {
    if (write.result || !scanner.isResolving) scanner.scanner.current?.focus();
  }, [write.result, scanner.scanner, scanner.isResolving]);
  const send = () => {
    void write.send({
      id: transfer.id,
      action: "receive",
      body: receptionBody(transfer, reception.draft, conditions.readings),
    });
  };
  const missing = missingLines(transfer, reception.draft);
  return { ...reception, ...scanner, write, send, missing, conditions };
}
