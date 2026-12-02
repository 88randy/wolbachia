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
    unitText:
      lot.supply_version.unit === "piece" ? t("transfers.new.unit.piece") : lot.supply_version.unit,
  }));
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
  const { t } = useTranslation();
  const { draft, origins } = props;
  const originName = origins.find((origin) => origin.id === draft.originId)?.name ?? "—";
  const lots = props.lots ?? [];
  const choices = useChoices(lots);
  return (
    <>
      <FormSection title={t("allocation.assignment.sectionOrigin")}>
        {props.isOriginFixed ? (
          <p className="m-0 text-label text-ink-2">
            {t("allocation.delivery.originFixed", { name: originName })}
          </p>
        ) : (
          <OriginPicker draft={draft} origins={origins} />
        )}
      </FormSection>
      <FormSection
        title={t("allocation.assignment.sectionLots")}
        description={t("allocation.assignment.sectionLotsHint")}
      >
        <div className="flex min-w-0 flex-col gap-4">
          <LotAdder lots={lots} draft={draft} />
          {draft.lines
            .filter((line) => line.isPieceTracked)
            .map((line) => (
              <AssignmentPieceLine
                key={line.key}
                line={line}
                draft={draft}
                stockFailure={props.stockFailure}
              />
            ))}
          {draft.lines.some((line) => !line.isPieceTracked) && (
            <LineItemEditor
              idPrefix="delivery-line"
              items={draft.lines.filter((line) => !line.isPieceTracked)}
              choices={choices}
              showAvailable={false}
              isLotFixed
              rowNote={(item) => {
                const line = draft.lines.find((line) => line.key === item.key);
                return line ? (
                  <AssignmentStockNotice line={line} failure={props.stockFailure} />
                ) : null;
              }}
              onChange={(key, patch) => {
                if (patch.quantity !== undefined) draft.setQuantity(key, patch.quantity);
              }}
              onRemove={draft.removeLine}
            />
          )}
        </div>
      </FormSection>
    </>
  );
}
