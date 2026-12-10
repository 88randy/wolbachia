import type { MessageKey } from "@wolbachia/i18n";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "../../components/kit/StatusBadge";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatDate } from "../../format/use-formatters";
import type { TransferRow } from "../reg-queries";

type Column = DataTableColumn<TransferRow>;

/** Transferable fields: the national ID, named `rfc` in Mexican organizations (#462). */
type TransferField = "rfc" | "national_id";
export const FIELD_KEYS = {
  rfc: "regulatory.transfers.field.rfc",
  national_id: "regulatory.transfers.fieldNationalId",
} as const satisfies Record<TransferField, MessageKey>;

/** A value with a muted second line (the reference, the revocation reason). */
function Muted({ main, note }: { main: ReactNode; note: string | null | undefined }) {
  return (
    <span className="flex flex-col items-start gap-0.5">
      {main}
      {note && <span className="text-caption text-ink-2">{note}</span>}
    </span>
  );
}

function useWhoColumns(): Column[] {
  const { t } = useTranslation();
  return [
    {
      id: "institution",
      headerKey: "regulatory.transfers.col.institution",
      cell: (row) => (
        <Muted main={<strong>{row.recipient_institution}</strong>} note={row.reference} />
      ),
    },
    {
      id: "scope",
      headerKey: "regulatory.transfers.col.scope",
      cell: (row) =>
        `${row.center_name} · ${row.quadrant_code || t("regulatory.transfers.allQuadrants")}`,
    },
    {
      id: "fields",
      headerKey: "regulatory.transfers.col.fields",
      cell: (row) =>
        (Array.isArray(row.fields) ? (row.fields as string[]) : [])
          .map((field) => (field in FIELD_KEYS ? t(FIELD_KEYS[field as TransferField]) : field))
          .join(", "),
    },
  ];
}

function useStateColumns(): Column[] {
  const { t } = useTranslation();
  const format = useFormatDate();
  const revoked = (row: TransferRow) =>
    row.revocation_reason
      ? t("regulatory.transfers.revokedReason", { reason: row.revocation_reason })
      : null;
  return [
    {
      id: "validity",
      headerKey: "regulatory.transfers.col.validity",
      cell: (row) => `${format(row.valid_from)} – ${format(row.valid_until)}`,
    },
    {
      id: "status",
      headerKey: "regulatory.transfers.col.status",
      cell: (row) => (
        <Muted
          main={<StatusBadge domain="dataTransfer" state={row.status} />}
          note={revoked(row)}
        />
      ),
    },
    {
      id: "author",
      headerKey: "regulatory.transfers.col.author",
      cell: (row) => row.created_by_name ?? t("regulatory.access.system"),
    },
  ];
}

/** W59 columns: institution (reference under it), zone, fields, validity, status and author. */
export function useTransferColumns(): Column[] {
  return [...useWhoColumns(), ...useStateColumns()];
}
