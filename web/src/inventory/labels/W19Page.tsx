import { useSearch } from "@tanstack/react-router";
import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import {
  LABEL_KINDS,
  canPrintKind,
  isLabelKind,
  isPoolKind,
  labelsSearchSchema,
} from "../../labels/label-kinds";
import { toLabelRecord } from "../../labels/label-records";
import { LabelPrintPanel } from "../../labels/LabelPrintPanel";
import { useLabelText } from "../../labels/use-label-text";
import { useCan } from "../../session/use-can";
import { LabelControls } from "./LabelControls";
import { LabelPicker } from "./LabelPicker";
import { LotLabelExtras } from "./LotLabelExtras";
import { LotPrintPanel } from "./LotPrintPanel";
import { NewLabels } from "./NewLabels";
import { useLabelPicker } from "./use-label-picker";
import type { LabelPickerStart } from "./use-label-picker";

type Picker = ReturnType<typeof useLabelPicker>;

/** The ticked lots, each with the state the list holds now (a print just changed it). */
function tickedLots(model: Picker): Schemas["Lot"][] {
  return model.selected.flatMap((source) => {
    if (source.kind !== "lot") return [];
    const fresh = model.items.find((item) => item.kind === "lot" && item.row.id === source.row.id);
    return [fresh?.kind === "lot" ? fresh.row : source.row];
  });
}

/** Lots print through the server (a receipt each); every other kind prints from the browser. */
function PrintSide({ model }: { model: Picker }) {
  const text = useLabelText();
  if (model.kind === "lot") return <LotPrintPanel lots={tickedLots(model)} />;
  return <LabelPrintPanel records={model.selected.map((source) => toLabelRecord(source, text))} />;
}

/** W19: the one place to print QR labels. Pick a kind, tick records, print with format and copies. */
function LabelTool({
  start,
  kinds,
}: {
  start: LabelPickerStart;
  kinds: LabelPickerStart["kind"][];
}) {
  const { t } = useTranslation();
  const model = useLabelPicker(start);
  return (
    <ListPage title={t("inventory.labels.title")} description={t("inventory.labels.description")}>
      <LabelControls kinds={kinds} kind={model.kind} onKind={model.chooseKind} />
      {model.canMint && isPoolKind(model.kind) && (
        <NewLabels model={model.newLabels} kind={model.kind} />
      )}
      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <LabelPicker model={model} />
        <div className="flex min-w-0 flex-col gap-5 xl:sticky xl:top-4 xl:self-start">
          <PrintSide model={model} />
          {model.kind === "lot" && <LotLabelExtras lots={tickedLots(model)} />}
        </div>
      </div>
    </ListPage>
  );
}

/** Reads the kind the user may print and the optional deep link (`?kind=lot&code=L-0001`). */
export function W19Page() {
  const can = useCan();
  const search = labelsSearchSchema.parse(useSearch({ strict: false }));
  const kinds = LABEL_KINDS.filter((kind) => canPrintKind(can, kind));
  const asked = isLabelKind(search.kind) && kinds.includes(search.kind) ? search.kind : undefined;
  const first = kinds[0];
  if (first === undefined) return null;
  const start = asked === undefined ? { kind: first } : { kind: asked, code: search.code };
  return <LabelTool start={start} kinds={kinds} />;
}
