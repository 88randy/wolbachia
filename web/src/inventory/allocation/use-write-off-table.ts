import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useCan } from "../../session/use-can";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { voidInfoOf, useVoidReasonLabel } from "../../void";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { pageTableData } from "../../data-table/table-data";
import { WRITE_OFF_TABLE } from "./allocation-table";
import {
  ALLOCATION_PAGE_SIZE,
  courierDirectoryOptions,
  lotDirectoryOptions,
  writeOffListOptions,
} from "./allocation-query";
import { useWriteOffColumns } from "./use-write-off-columns";
import type { AllocationScope, WriteOff } from "./allocation-query";
import type { OverflowAction } from "../../components/templates/OverflowMenu";
import { NO_NAME } from "../../lookups/use-reference-names";

export function useWriteOffRead(scope: AllocationScope, route: string) {
  const controller = useTableUrlState(WRITE_OFF_TABLE);
  const query = useQuery(writeOffListOptions(scope, controller.state, route));
  const lots = useQuery(lotDirectoryOptions(scope, route)).data;
  const people = useQuery(courierDirectoryOptions(scope, route)).data;
  const columns = useWriteOffColumns({ lots, people });
  const data = pageTableData(query, controller.state.page, ALLOCATION_PAGE_SIZE);
  return { controller, columns, data };
}
export function useWriteOffActions() {
  const { t } = useTranslation();
  const can = useCan();
  const [voiding, setVoiding] = useState<WriteOff | null>(null);
  const close = () => {
    setVoiding(null);
  };
  const voidOf = useWriteOffVoidInfo();
  const rowMenu = (row: WriteOff): OverflowAction[] =>
    can(row.kind === "lot" ? "inventory.write_off" : "bag.dispose")
      ? [
          {
            id: "void",
            label: t(
              row.is_voided ? "allocation.writeOff.alreadyVoided" : "allocation.writeOff.void",
            ),
            disabled: row.is_voided,
            onSelect: () => {
              setVoiding(row);
            },
          },
        ]
      : [];
  return { voiding, close, voidOf, rowMenu };
}

function useWriteOffVoidInfo() {
  const formatWhen = useFormatDateTime();
  const reasonLabel = useVoidReasonLabel();
  const voidOf = (row: WriteOff) =>
    voidInfoOf(
      {
        ...row,
        void_reason_code: row.void_reason_code ?? undefined,
        void_reason: row.void_reason ?? undefined,
      },
      () => row.voided_by_name ?? NO_NAME,
      { formatWhen, reasonLabel },
    );
  return voidOf;
}
