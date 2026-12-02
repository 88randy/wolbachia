import { NumberCell } from "@/components/kit/NumberCell";
import { StatusBadge } from "@/components/kit/StatusBadge";
import { usePeek } from "@/components/kit/use-peek";
import { useCenterColumns } from "../data-table/center-column";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useLanguage } from "../i18n/use-language";
import { StatusPill } from "../ui/StatusPill";
import { LabName } from "./LabName";
import { SampleCode } from "./SampleCode";
import { BagCodeLink } from "./trace/BagCodeLink";
import { SampleOrigin } from "./trace/SampleOrigin";
import { otherOriginKey } from "./trace/sample-origin";
import type { MaterialRow, PaddleRow, RecountRow, SampleRow, ShipmentRow } from "./lab-lists";

function date(format: (iso: string) => string, iso: string) {
  return <time dateTime={iso}>{format(iso)}</time>;
}

export function useRecountColumns(): DataTableColumn<RecountRow>[] {
  return [
    {
      id: "bag_code",
      headerKey: "lab.col.bag",
      cell: (row) => <BagCodeLink code={row.bag_code} />,
    },
    {
      id: "state",
      headerKey: "lab.col.state",
      cell: (row) => <StatusBadge domain="recount" state={row.state} />,
    },
  ];
}

export function usePaddleColumns(): DataTableColumn<PaddleRow>[] {
  const format = useFormatDateTime();
  return [
    { id: "code", headerKey: "lab.col.code", cell: (row) => row.code },
    {
      id: "location",
      headerKey: "lab.col.location",
      cell: (row) => <LabName kind="location" id={row.location_id} />,
    },
    {
      id: "created_at",
      headerKey: "lab.paddles.created",
      cell: (row) => date(format, row.created_at),
    },
  ];
}

function useShipmentStatusColumns(): DataTableColumn<ShipmentRow>[] {
  const { t } = useTranslation();
  return [
    {
      id: "rfc",
      headerKey: "lab.col.rfc",
      cell: (row) => (row.rfc === "" ? t("lab.shipments.rfcOmitted") : row.rfc),
    },
    {
      id: "state",
      headerKey: "lab.col.state",
      cell: (row) => (
        <StatusBadge domain="shipment" state={row.is_superseded ? "superseded" : "current"} />
      ),
    },
  ];
}

/** The results list cannot filter by shipment: the count opens the shipment's quick view. */
export function useShipmentColumns(): DataTableColumn<ShipmentRow>[] {
  const format = useFormatDateTime();
  const peek = usePeek();
  return [
    { id: "code", headerKey: "lab.col.code", cell: (row) => row.code },
    { id: "recipient", headerKey: "lab.col.recipient", cell: (row) => row.recipient_institution },
    { id: "cutoff", headerKey: "lab.col.cutoff", cell: (row) => date(format, row.cutoff) },
    {
      id: "samples",
      headerKey: "lab.shipments.samples",
      align: "end",
      cell: (row) => (
        <NumberCell
          value={row.source_snapshot.length}
          link={peek.linkFor(row.code)}
          filter={row.code}
        />
      ),
    },
    ...useShipmentStatusColumns(),
  ];
}

/** The attempts behind the count are listed in the sample's quick view. */
function useSampleTailColumns(): DataTableColumn<SampleRow>[] {
  const format = useFormatDateTime();
  const peek = usePeek();
  return [
    {
      id: "attempts",
      headerKey: "lab.col.attempts",
      align: "end",
      cell: (row) => (
        <NumberCell value={row.attempts.length} link={peek.linkFor(row.code)} filter={row.code} />
      ),
    },
    { id: "created_at", headerKey: "lab.col.date", cell: (row) => date(format, row.created_at) },
  ];
}

function originColumn(t: (key: MessageKey) => string): DataTableColumn<SampleRow> {
  return {
    id: "origin",
    headerKey: "lab.col.origin",
    cell: (row) => {
      const key = otherOriginKey(row);
      return <SampleOrigin bagCode={row.bag_code} otherOrigin={key ? t(key) : ""} />;
    },
  };
}

export function useSampleColumns(): DataTableColumn<SampleRow>[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const base: DataTableColumn<SampleRow>[] = [
    { id: "code", headerKey: "lab.col.code", cell: (row) => <SampleCode sample={row} /> },
    originColumn(t),
    {
      id: "quadrant",
      headerKey: "lab.col.quadrant",
      cell: (row) => <LabName kind="quadrant" id={row.quadrant_id} />,
    },
    {
      id: "received",
      headerKey: "lab.col.received",
      cell: (row) =>
        row.receipt ? (
          date(format, row.receipt.created_at)
        ) : (
          <StatusPill tone="warning">{t("lab.no")}</StatusPill>
        ),
    },
    {
      id: "result",
      headerKey: "lab.col.result",
      cell: (row) => <StatusBadge domain="sampleResult" state={row.result_status} />,
    },
    ...useSampleTailColumns(),
  ];
  return useCenterColumns(base, (row) => row.center_id, { after: "code" });
}

export function MaterialNotice({ row }: { row: MaterialRow }) {
  return (
    <StatusBadge
      domain="materialNotice"
      state={row.notifications.length > 0 ? "recorded" : "pending"}
    />
  );
}

function materialState(row: MaterialRow) {
  if (row.is_voided) return "voided";
  if (row.delivery_id) return "delivered";
  return row.notifications.length === 0 ? "blocked" : "not_delivered";
}

export function MaterialDelivery({ row }: { row: MaterialRow }) {
  return <StatusBadge domain="materialRequest" state={materialState(row)} />;
}

export function useMaterialColumns(): DataTableColumn<MaterialRow>[] {
  const { language } = useLanguage();
  return [
    { id: "code", headerKey: "lab.col.code", cell: (row) => row.code },
    { id: "recipient", headerKey: "lab.col.recipient", cell: (row) => row.recipient_institution },
    {
      id: "location",
      headerKey: "lab.col.location",
      cell: (row) => <LabName kind="location" id={row.location_id} />,
    },
    {
      id: "quantity",
      headerKey: "lab.col.quantity",
      align: "end",
      cell: (row) => new Intl.NumberFormat(language).format(Number(row.quantity)),
    },
    { id: "notice", headerKey: "lab.col.notice", cell: (row) => <MaterialNotice row={row} /> },
    {
      id: "delivery",
      headerKey: "lab.col.delivery",
      cell: (row) => <MaterialDelivery row={row} />,
    },
  ];
}
