import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import type { Fact } from "../../components/kit/FactList";
import { RowQuickView } from "../../components/kit/RowQuickView";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { EntityName } from "../../lookups/EntityName";
import { areaDetailText, lengthDetailText } from "./area-format";

type Quadrant = Schemas["Quadrant"];

const centerFact = (row: Quadrant, label: string): Fact => ({
  id: "center",
  label,
  value: <EntityName kind="center" id={row.center} />,
});

function useQuadrantFacts(): (row: Quadrant) => Fact[] {
  const { t, i18n } = useTranslation();
  const format = useFormatDateTime();
  return (row) => {
    const { area_m2: area, perimeter_m: perimeter } = row.current_version ?? {};
    const version = row.current_version;
    return [
      centerFact(row, t("geography.field.center")),
      {
        id: "area",
        label: t("geography.field.area"),
        value: area == null ? "—" : areaDetailText(t, i18n.language, area),
      },
      {
        id: "perimeter",
        label: t("geography.field.perimeter"),
        value: perimeter == null ? "—" : lengthDetailText(t, i18n.language, perimeter),
      },
      { id: "revision", label: t("geography.field.revision"), value: version?.revision ?? "—" },
      {
        id: "effective",
        label: t("geography.field.effective"),
        value: version ? format(version.effective_from) : "—",
      },
    ];
  };
}

/** The quadrant in `?peek=`: center, measures and the current version; the record has the map. */
export function QuadrantQuickView({
  rows,
  isLoading,
}: {
  rows: readonly Quadrant[];
  isLoading: boolean;
}) {
  const { t } = useTranslation();
  return (
    <RowQuickView
      kind={t("discovery.typeOne.quadrant")}
      rows={rows}
      codeOf={(row) => row.code}
      isLoading={isLoading}
      facts={useQuadrantFacts()}
      record={(code) => ({ to: "/quadrants/$code/versions", params: { code } })}
    />
  );
}
