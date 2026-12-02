import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { useLanguage } from "../../i18n/use-language";
import { outerVertices } from "./permit-geometry";
import type { Vertex } from "./permit-geometry";

/** Fixed decimals so every coordinate lines up (about 0.1 m, finer than any GPS fix). */
const COORDINATE_DECIMALS = 6;

interface Row {
  index: number;
  vertex: Vertex;
}

function useZoneColumns(): CardTableColumn<Row>[] {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const number = new Intl.NumberFormat(language, {
    minimumFractionDigits: COORDINATE_DECIMALS,
    maximumFractionDigits: COORDINATE_DECIMALS,
  });
  return [
    { id: "vertex", header: t("permits.zone.vertex"), cell: (row) => row.index + 1, fit: "nowrap" },
    {
      id: "lng",
      header: t("permits.zone.longitude"),
      align: "end",
      cell: (row) => number.format(row.vertex[0]),
    },
    {
      id: "lat",
      header: t("permits.zone.latitude"),
      align: "end",
      cell: (row) => number.format(row.vertex[1]),
    },
  ];
}

/** Table alternative of the zone: the official polygon's vertices (a map would draw the same). */
export function PermitZoneTable({ geometry }: { geometry: unknown }) {
  const { t } = useTranslation();
  const columns = useZoneColumns();
  const rows = outerVertices(geometry).map((vertex, index) => ({ index, vertex }));
  if (rows.length === 0)
    return <p className="m-0 px-5 py-4 text-label text-ink-2">{t("permits.zone.none")}</p>;
  return (
    <CardTable
      label={t("permits.zone.caption")}
      columns={columns}
      rows={rows}
      rowKey={(row) => String(row.index)}
    />
  );
}
