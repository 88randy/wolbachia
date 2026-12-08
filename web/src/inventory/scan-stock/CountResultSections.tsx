import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { CountSection } from "./CountSection";
import type { CountResult } from "./use-location-count";

type Unit = Schemas["CountUnit"];
type Unexpected = Schemas["CountUnexpected"];

const mono = (value: string) => <span className="font-mono">{value}</span>;
const unitKey = (unit: Pick<Unit, "piece_id" | "lot_id">) => unit.piece_id ?? unit.lot_id;

function useUnitColumns(): CardTableColumn<Unit>[] {
  const { t } = useTranslation();
  return [
    {
      id: "code",
      header: t("stockScan.count.colCode"),
      fit: "nowrap",
      cell: (u) => mono(u.piece_code ?? u.lot_code),
    },
    {
      id: "lot",
      header: t("stockScan.count.colLot"),
      fit: "nowrap",
      cell: (u) => mono(u.lot_code),
    },
    {
      id: "quantity",
      header: t("stockScan.count.colQuantity"),
      align: "end",
      cell: (u) => `${u.quantity} ${u.unit}`,
    },
  ];
}

function useCodeColumns<Row>(read: (row: Row) => string): CardTableColumn<Row>[] {
  const { t } = useTranslation();
  return [
    {
      id: "code",
      header: t("stockScan.count.colCode"),
      fit: "nowrap",
      cell: (row) => mono(read(row)),
    },
  ];
}

function UnitSections({ result }: { result: CountResult }) {
  const columns = useUnitColumns();
  const unexpected = useCodeColumns<Unexpected>((row) => row.code);
  return (
    <>
      <CountSection
        title="stockScan.count.sectionFound"
        rows={result.found}
        columns={columns}
        rowKey={unitKey}
      />
      <CountSection
        title="stockScan.count.sectionMissing"
        rows={result.missing}
        columns={columns}
        rowKey={unitKey}
      />
      <CountSection
        title="stockScan.count.sectionUnexpected"
        rows={result.unexpected}
        columns={unexpected}
        rowKey={unitKey}
      />
    </>
  );
}

function CodeSections({ result }: { result: CountResult }) {
  const columns = useCodeColumns<string>((code) => code);
  return (
    <>
      <CountSection
        title="stockScan.count.sectionUnrecognized"
        rows={result.unrecognized}
        columns={columns}
        rowKey={(c) => c}
      />
      {result.ignored.length > 0 && (
        <CountSection
          title="stockScan.count.sectionIgnored"
          hint="stockScan.count.ignoredHint"
          rows={result.ignored}
          columns={columns}
          rowKey={(c) => c}
        />
      )}
    </>
  );
}

/** Found, missing, unexpected, unrecognized and ignored units of a comparison or a closed count. */
export function CountResultSections({ result }: { result: CountResult }) {
  return (
    <div className="flex flex-col gap-5">
      <UnitSections result={result} />
      <CodeSections result={result} />
    </div>
  );
}
