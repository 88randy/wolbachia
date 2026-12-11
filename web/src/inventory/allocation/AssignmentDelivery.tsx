import { unitLabel } from "../unit-label";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { FormSection } from "../../components/kit/FormSection";
import { Combobox } from "../../ui/Combobox";
import { LineItemEditor } from "../line-items/LineItemEditor";
import type { LineChoice } from "../line-items/LineItemEditor";
import { LotAdder } from "./LotAdder";
import { AssignmentPieceLine } from "./AssignmentPieceLine";
import { AssignmentStockNotice } from "./AssignmentStockNotice";
import type { AssignmentStockFailure } from "./assignment-stock-failure";
import type { AssignmentDraft } from "./use-assignment-draft";

function OriginPicker({
  draft,
  origins,
}: {
  draft: AssignmentDraft;
  origins: readonly Schemas["Location"][];
}) {
  const { t } = useTranslation();
  const options = origins.map((origin) => ({
    value: origin.id,
    label: origin.name,
    detail: origin.code,
  }));
  return (
    <div className="flex max-w-md min-w-0 flex-col gap-1.5">
      <label htmlFor="allocation-origin" className="text-label font-medium text-ink">
        {t("allocation.assignment.origin")}
      </label>
      <Combobox
        id="allocation-origin"
        value={draft.originId}
        options={options}
        placeholder={t("allocation.assignment.originPlaceholder")}
        emptyMessage={t("inventory.option.noWarehouses")}
        onValueChange={draft.setOriginId}
      />
    </div>
  );
}

/** What each added lot shows: its name and the unit its quantity is counted in. */
function useChoices(lots: readonly Schemas["Lot"][]): LineChoice[] {
  const { t } = useTranslation();
  return lots.map((lot) => ({
    value: lot.id,
    label: `${lot.supply_version.label} · ${lot.code}`,
    unitText: unitLabel(t, lot.supply_version.unit),
  }));
}

function OriginSection(props: {
  draft: AssignmentDraft;
  origins: readonly Schemas["Location"][];
  isFixed: boolean | undefined;
}) {
  const { t } = useTranslation();
  const { draft, origins } = props;
  const originName = origins.find((origin) => origin.id === draft.originId)?.name ?? "—";
  return (
    <FormSection title={t("allocation.assignment.sectionOrigin")}>
      {props.isFixed ? (
        <p className="m-0 text-label text-ink-2">
          {t("allocation.delivery.originFixed", { name: originName })}
        </p>
      ) : (
        <OriginPicker draft={draft} origins={origins} />
      )}
    </FormSection>
  );
}

function CountedLines(props: {
  draft: AssignmentDraft;
  choices: LineChoice[];
  stockFailure: AssignmentStockFailure | undefined;
}) {
  const { draft, stockFailure } = props;
  return (
    <LineItemEditor
      idPrefix="delivery-line"
      items={draft.lines.filter((line) => !line.isPieceTracked)}
      choices={props.choices}
      showAvailable={false}
      isLotFixed
      rowNote={(item) => {
        const line = draft.lines.find((line) => line.key === item.key);
        return line ? <AssignmentStockNotice line={line} failure={stockFailure} /> : null;
      }}
      onChange={(key, patch) => {
        if (patch.quantity !== undefined) draft.setQuantity(key, patch.quantity);
      }}
      onRemove={draft.removeLine}
    />
  );
}

function PieceLines(props: {
  draft: AssignmentDraft;
  stockFailure: AssignmentStockFailure | undefined;
}) {
  return props.draft.lines
    .filter((line) => line.isPieceTracked)
    .map((line) => (
      <AssignmentPieceLine
        key={line.key}
        line={line}
        draft={props.draft}
        stockFailure={props.stockFailure}
      />
    ));
}

function LotsSection(props: {
  draft: AssignmentDraft;
  lots: readonly Schemas["Lot"][];
  stockFailure: AssignmentStockFailure | undefined;
}) {
  const { t } = useTranslation();
  const { draft, lots, stockFailure } = props;
  const choices = useChoices(lots);
  return (
    <FormSection
      title={t("allocation.assignment.sectionLots")}
      description={t("allocation.assignment.sectionLotsHint")}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <LotAdder lots={lots} draft={draft} />
        <PieceLines draft={draft} stockFailure={stockFailure} />
        {draft.lines.some((line) => !line.isPieceTracked) && (
          <CountedLines draft={draft} choices={choices} stockFailure={stockFailure} />
        )}
      </div>
    </FormSection>
  );
}

/** The form of one delivery: where it leaves from, and which lots with how much of each. */
export function AssignmentDelivery(props: {
  draft: AssignmentDraft;
  lots: readonly Schemas["Lot"][] | undefined;
  origins: readonly Schemas["Location"][];
  /** A saved delivery keeps its warehouse; to change it, void it and create another. */
  isOriginFixed?: boolean;
  stockFailure?: AssignmentStockFailure | undefined;
}) {
  return (
    <>
      <OriginSection draft={props.draft} origins={props.origins} isFixed={props.isOriginFixed} />
      <LotsSection draft={props.draft} lots={props.lots ?? []} stockFailure={props.stockFailure} />
    </>
  );
}
